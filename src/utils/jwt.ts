import jwt from "jsonwebtoken";
import config from "../config/index.js";

// ─── Customer JWT ────────────────────────────────────

export interface JwtPayload {
  customerId: string;
  email: string;
}

export const generateAccessToken = (payload: JwtPayload): string => {
  return jwt.sign(payload, config.JWT_SECRET, { expiresIn: config.JWT_EXPIRES_IN as any });
};

export const generateRefreshToken = (payload: JwtPayload): string => {
  return jwt.sign(payload, config.JWT_REFRESH_SECRET, { expiresIn: config.JWT_REFRESH_EXPIRES_IN as any });
};

export const verifyAccessToken = (token: string): JwtPayload => {
  return jwt.verify(token, config.JWT_SECRET) as JwtPayload;
};

export const verifyRefreshToken = (token: string): JwtPayload => {
  return jwt.verify(token, config.JWT_REFRESH_SECRET) as JwtPayload;
};

export const generateTokens = (payload: JwtPayload): { accessToken: string; refreshToken: string } => {
  return {
    accessToken: generateAccessToken(payload),
    refreshToken: generateRefreshToken(payload),
  };
};

// ─── Manager JWT ─────────────────────────────────────

export interface ManagerJwtPayload {
  managerId: string;
  email: string;
  role: string;
}

export const generateManagerAccessToken = (payload: ManagerJwtPayload): string => {
  return jwt.sign(payload, config.JWT_SECRET, { expiresIn: config.JWT_EXPIRES_IN as any });
};

export const generateManagerRefreshToken = (payload: ManagerJwtPayload): string => {
  return jwt.sign(payload, config.JWT_REFRESH_SECRET, { expiresIn: config.JWT_REFRESH_EXPIRES_IN as any });
};

export const verifyManagerAccessToken = (token: string): ManagerJwtPayload => {
  return jwt.verify(token, config.JWT_SECRET) as ManagerJwtPayload;
};

export const verifyManagerRefreshToken = (token: string): ManagerJwtPayload => {
  return jwt.verify(token, config.JWT_REFRESH_SECRET) as ManagerJwtPayload;
};

export const generateManagerTokens = (payload: ManagerJwtPayload): { accessToken: string; refreshToken: string } => {
  return {
    accessToken: generateManagerAccessToken(payload),
    refreshToken: generateManagerRefreshToken(payload),
  };
};

