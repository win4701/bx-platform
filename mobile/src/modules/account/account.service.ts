import { accountRepository } from './account.repository';
import { deletionSchema } from './account.schema';
import { secureStore } from '@/core/security/secureStore';

export const accountService = {
  async deleteAccount(input: { confirmation: string; reason?: string }): Promise<void> {
    const parsed = deletionSchema.parse(input);
    const payload = {
      confirmation: parsed.confirmation,
      ...(parsed.reason !== undefined ? { reason: parsed.reason } : {}),
    };
    await accountRepository.deleteAccount(payload);
    await secureStore.clearSession();
  },
};
