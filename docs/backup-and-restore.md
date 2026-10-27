# Backup and Restore

MBank keeps all its important data (customers, accounts, balances, transactions, audit logs) in PostgreSQL, so that is what gets backed up. The backup is done by the server, not by the Node app. A cron job runs `scripts/backup.sh` once a day, so backups keep happening even if the app is down or pm2 has crashed.

One run of `scripts/backup.sh` does this:

1. `pg_dump` the database in custom format (compressed, one consistent snapshot, does not block normal reads and writes).
2. Check the dump can be read back with `pg_restore --list` and that it actually has tables in it.
3. Encrypt it with [age](https://age-encryption.org) using only a **public** key. The server can make backups but cannot open them, so if the server is hacked the old backups are still safe.
4. Upload it off the server with [rclone](https://rclone.org) to `daily/`, and on Sundays also to `weekly/`.
5. Delete old copies (default: 3 days on the server, 7 days in `daily/`, 35 days in `weekly/`). Old copies are only deleted after today's upload worked.
6. Ping a healthcheck URL (optional) so you get an email if a run fails or does not run at all.

`scripts/restore.sh` does the opposite: download, decrypt, restore into a database in one transaction (all or nothing), then print row counts so you can compare with production.

## One-time setup

### 1. Install the tools on the server

```bash
sudo apt install age rclone
psql "postgresql://...your db url without ?schema=..." -c 'SHOW server_version'
sudo apt install postgresql-client-16   # same major version as the server, or newer
```

`pg_dump` refuses to dump a server that is newer than itself, so the client version matters. If Ubuntu does not have the version you need, add the official PostgreSQL apt repository.

### 2. Make the encryption key (on your laptop, not the server)

```bash
age-keygen -o ~/mbank-backup.key
# prints: Public key: age1....
```

- Copy the `age1...` public key. This is the only part that goes on the server.
- Keep `mbank-backup.key` in two safe places (for example a password manager and a USB stick). **If this file is lost, every backup is useless.**
- Never copy the private key to the server. The script refuses to run if it finds a private key in `BACKUP_AGE_RECIPIENT`.
- Optional: make a second key as a spare and put both public keys in `BACKUP_AGE_RECIPIENT`, separated by a space. Either key can then open the backups.

### 3. Set up off-site storage

Any storage that rclone supports works. Cloudflare R2 and Backblaze B2 both have a small free tier, which is enough for a project this size (check their pricing pages).

1. Create a bucket, for example `mbank-backups`.
2. Create an API token that can only access that bucket.
3. On the server run `rclone config` and create a remote called `offsite`. For Cloudflare R2, choose provider `Cloudflare` and set `no_check_bucket = true`, otherwise uploads fail when the token is not allowed to create buckets.
4. Test it: `rclone touch offsite:mbank-backups/test.txt && rclone ls offsite:mbank-backups`

If your storage supports it, a lifecycle rule or object lock on the bucket is even better than the script's own clean-up, because then someone who gets into the server cannot delete the backups.

### 4. Healthcheck (optional, recommended)

A cron job that fails is silent. On [healthchecks.io](https://healthchecks.io) create a check with period 1 day and grace time about 2 hours, then copy its ping URL into `BACKUP_HEALTHCHECK_URL`. You get an email if a backup fails or if no backup happens that day.

### 5. Read-only backup user (self-hosted Postgres 14+)

The backup does not need to write anything, so it should not use the app's user:

```sql
CREATE ROLE mbank_backup LOGIN PASSWORD 'change-me';
GRANT pg_read_all_data TO mbank_backup;
```

Then set `BACKUP_DATABASE_URL=postgresql://mbank_backup:change-me@localhost:5432/mbank`. If this is not set, the script uses `DATABASE_URL`.

**Managed database (Prisma Postgres, Neon, Supabase, Railway, RDS, ...):** use the provider's *direct* connection string, not the pooled one. `pg_dump` does not work properly through a transaction-mode pooler like PgBouncer. Also check what backups the provider already does and for how long it keeps them. This script is then a second copy that you control.

MBank's production database is on **Prisma Postgres**. Prisma adds its own extension, `prisma_postgres`, which only exists on Prisma's servers, so it is in every dump. `restore.sh` checks which extensions the target server has, skips the ones it cannot install and prints their names (`skipping extension(s) not available on this server: prisma_postgres`). MBank's tables do not use that extension, so the restore still works on a normal PostgreSQL server. This problem was found by the first restore test, which is exactly why the restore test matters.

### 6. Add the settings to the server's `.env`

```bash
BACKUP_AGE_RECIPIENT=age1...your-public-key
BACKUP_RCLONE_REMOTE=offsite:mbank-backups
BACKUP_HEALTHCHECK_URL=https://hc-ping.com/your-uuid
# BACKUP_DATABASE_URL=postgresql://mbank_backup:...@localhost:5432/mbank
```

All options are listed in `.env.example`. The script reads `.env` itself. Prisma-only URL options like `?schema=public` are removed automatically because `pg_dump` does not accept them.

### 7. Run it once by hand

```bash
cd ~/mbank-backend
bash scripts/backup.sh
rclone ls offsite:mbank-backups
```

### 8. Schedule it with cron

```bash
timedatectl          # check the server timezone first
crontab -e
```

If the server clock is UTC, this runs at 20:30 UTC, which is 03:00 in Myanmar, when almost nobody is using the bank:

```
30 20 * * * bash /home/deploy/mbank-backend/scripts/backup.sh >> /home/deploy/mbank-backups/backup.log 2>&1
```

Change the paths to your deploy folder. Because CI does `git reset --hard` on every deploy, cron always runs the latest committed version of the script. Try not to deploy at 20:30 UTC: `prisma migrate deploy` has to wait for the dump to finish if it changes a table.

### 9. Test the restore (do not skip this)

A backup that was never restored is only a hope. On your laptop:

```bash
createdb mbank_restore_test
bash scripts/restore.sh -i ~/mbank-backup.key \
  offsite:mbank-backups/daily/mbank_20261019T203001Z.dump.age \
  postgresql://postgres@localhost:5432/mbank_restore_test
```

It prints the row count of every table and the latest Prisma migration. Compare a few counts with production, for example the number of accounts and transactions. Do this once after setup and then about once a month.

## Restoring after a real failure

1. Stop the app so nothing new is written: `pm2 stop mbank-backend`
2. Create a new, empty database (on the same server or a new one).
3. Run `scripts/restore.sh` with the newest backup into that database. Run it from your laptop if the database is reachable from there. If you have to copy the private key to the server, delete it afterwards.
4. Point `DATABASE_URL` in `.env` at the restored database and run `pm2 restart mbank-backend --update-env`.
5. Check the app. The `_prisma_migrations` table is restored too, so the next deploy only applies migrations that are newer than the backup.
6. Anything that happened after the backup time is lost. Use the audit log and email notifications to find out what is missing.

`restore.sh` will not restore over a database that already has tables, unless you pass `--clean` and type the database name to confirm.

## What this does not cover

- **Up to 24 hours of data can be lost**, because there is one backup per day. For a real bank this is too much. Real banks use continuous WAL archiving with point-in-time recovery (for example pgBackRest or WAL-G) plus a standby server, so they can restore to a few minutes before the failure. A replica on its own is not a backup, because a wrong `DELETE` is copied to the replica too.
- **Redis is not backed up.** It only holds BullMQ job data. The tier evaluation schedule is created again when the app starts (`upsertJobScheduler`), and the real data is in Postgres.
- **The `.env` secrets are not backed up** (JWT secrets, SMTP password). Keep a copy in a password manager.
- **Restore is manual**, so recovery time depends on someone being available to do the steps above.
