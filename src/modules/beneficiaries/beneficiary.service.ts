import { BeneficiaryRepository } from "./beneficiary.repository.js";
import {
  createBeneficiarySchema,
  updateBeneficiarySchema,
  beneficiaryIdParamSchema,
} from "./beneficiary.schema.js";
import { TransactionsRepository } from "../transactions/transactions.repository.js";
import { HttpError } from "../../utils/http-error.js";

type BeneficiaryRow = {
  id: string;
  nickname: string;
  createdAt: Date;
  account: {
    accountNumber: string;
    customer: { fullName: string; status: string };
  };
};

/**
 * Saved transfer recipients ("beneficiaries") for customers. A beneficiary is a
 * nickname pointing at another customer's account, so the transfer form can
 * offer a pick-list instead of retyping account numbers. Transfers themselves
 * still go through POST /api/transactions/transfer with the account number.
 */
export class BeneficiaryService {
  private repo: BeneficiaryRepository;
  private txRepo: TransactionsRepository;

  constructor() {
    this.repo = new BeneficiaryRepository();
    this.txRepo = new TransactionsRepository();
  }

  async list(customerId: string) {
    const beneficiaries = await this.repo.listByCustomer(customerId);
    return { data: beneficiaries.map((b) => this.toResponse(b)) };
  }

  async create(customerId: string, body: unknown) {
    const validated = createBeneficiarySchema.parse(body);

    const account = await this.txRepo.findAccountByNumber(validated.accountNumber);
    if (!account) {
      throw new HttpError(404, "Account not found");
    }

    if (account.customerId === customerId) {
      throw new HttpError(400, "Cannot add your own account as a beneficiary");
    }

    const existing = await this.repo.findByAccountForCustomer(customerId, account.id);
    if (existing) {
      throw new HttpError(409, "This account is already saved as a beneficiary");
    }

    const beneficiary = await this.repo.create({
      customerId,
      accountId: account.id,
      nickname: validated.nickname,
    });

    return this.toResponse(beneficiary);
  }

  async updateNickname(customerId: string, beneficiaryId: string, body: unknown) {
    const param = beneficiaryIdParamSchema.parse({ beneficiaryId });
    const validated = updateBeneficiarySchema.parse(body);

    await this.getOwned(customerId, param.beneficiaryId);

    const updated = await this.repo.updateNickname(param.beneficiaryId, validated.nickname);
    return this.toResponse(updated);
  }

  async remove(customerId: string, beneficiaryId: string) {
    const param = beneficiaryIdParamSchema.parse({ beneficiaryId });

    await this.getOwned(customerId, param.beneficiaryId);
    await this.repo.delete(param.beneficiaryId);

    return { message: "Beneficiary removed" };
  }

  private async getOwned(customerId: string, beneficiaryId: string) {
    const beneficiary = await this.repo.findByIdForCustomer(beneficiaryId, customerId);
    if (!beneficiary) {
      throw new HttpError(404, "Beneficiary not found");
    }
    return beneficiary;
  }

  private toResponse(b: BeneficiaryRow) {
    return {
      id: b.id,
      nickname: b.nickname,
      accountNumber: b.account.accountNumber,
      holderName: b.account.customer.fullName,
      // Only Active accounts can receive transfers; surfaced so the transfer
      // form can grey out recipients that would be rejected anyway.
      canReceive: b.account.customer.status === "Active",
      createdAt: b.createdAt,
    };
  }
}
