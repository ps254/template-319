import { Args, Parent, Query, ResolveField, Resolver } from '@nestjs/graphql';
import { AccountModel, MonthlyStatModel, UserModel } from './models.js';
import { WalletService } from './wallet.service.js';

@Resolver(() => UserModel)
export class UserResolver {
  constructor(private readonly wallet: WalletService) {}

  @Query(() => UserModel, { nullable: true })
  user(@Args('name') name: string): Promise<UserModel | null> {
    return this.wallet.getUserByName(name);
  }

  @ResolveField(() => [AccountModel])
  accounts(@Parent() user: UserModel): Promise<AccountModel[]> {
    return this.wallet.getAccountsWithBalances(user.id);
  }

  @ResolveField(() => [MonthlyStatModel])
  monthlyStats(@Parent() user: UserModel): Promise<MonthlyStatModel[]> {
    return this.wallet.getMonthlyStats(user.id);
  }
}
