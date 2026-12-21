import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { AccountModel, TransactionModel } from './models.js';
import { WalletService } from './wallet.service.js';

@Resolver(() => AccountModel)
export class AccountResolver {
  constructor(private readonly wallet: WalletService) {}

  @ResolveField(() => [TransactionModel])
  transactions(@Parent() account: AccountModel): Promise<TransactionModel[]> {
    return this.wallet.getAccountTransactions(account.id);
  }
}
