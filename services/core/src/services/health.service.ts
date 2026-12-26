import { healthRepository } from "../repositories/health.repository";

export const healthService = { isReady: () => healthRepository.canConnect() };
