import { Args, Int, Mutation, Resolver } from '@nestjs/graphql';
import { TransactionModel } from './models.js';
import { WalletService } from './wallet.service.js';

@Resolver()
export class WalletResolver {
  constructor(private readonly wallet: WalletService) {}

  @Mutation(() => TransactionModel)
  deposit(
    @Args('accountId', { type: () => Int }) accountId: number,
    @Args('amount') amount: string,
  ): Promise<TransactionModel> {
    return this.wallet.deposit(accountId, amount);
  }

  @Mutation(() => TransactionModel)
  withdraw(
    @Args('accountId', { type: () => Int }) accountId: number,
    @Args('amount') amount: string,
  ): Promise<TransactionModel> {
    return this.wallet.withdraw(accountId, amount);
  }

  @Mutation(() => TransactionModel)
  transfer(
    @Args('fromAccountId', { type: () => Int }) fromAccountId: number,
    @Args('toAccountId', { type: () => Int }) toAccountId: number,
    @Args('amount') amount: string,
  ): Promise<TransactionModel> {
    return this.wallet.transfer(fromAccountId, toAccountId, amount);
  }
}
