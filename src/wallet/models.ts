import { Field, Int, ObjectType, registerEnumType } from '@nestjs/graphql';
import { TransactionStatus } from '../generated/prisma/client.js';

registerEnumType(TransactionStatus, { name: 'TransactionStatus' });

@ObjectType()
export class TransactionModel {
  @Field(() => Int)
  id!: number;

  @Field()
  amount!: string;

  @Field()
  status!: TransactionStatus;

  @Field()
  createdAt!: Date;

  accountFromId!: number | null;
  accountToId!: number | null;
}

@ObjectType()
export class AccountModel {
  @Field(() => Int)
  id!: number;

  @Field()
  currency!: string;

  @Field()
  balance!: string;

  @Field()
  available!: string;

  userId!: number;
}

@ObjectType()
export class MonthlyStatModel {
  @Field()
  month!: string;

  @Field()
  currency!: string;

  @Field()
  income!: string;

  @Field()
  expense!: string;

  @Field(() => Int)
  count!: number;
}

@ObjectType()
export class UserModel {
  @Field(() => Int)
  id!: number;

  @Field()
  name!: string;
}
