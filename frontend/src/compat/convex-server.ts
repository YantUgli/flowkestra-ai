/* eslint-disable @typescript-eslint/no-explicit-any */
export type GenericId<TableName extends string = string> = string & {
  __tableName?: TableName;
};

export type FunctionReference<
  Type extends "query" | "mutation" | "action" = "query" | "mutation" | "action",
  Visibility extends "public" | "internal" = "public" | "internal",
  Args extends Record<string, any> = Record<string, any>,
  ReturnType = any,
> = {
  __rpc: string;
  _type?: Type;
  _visibility?: Visibility;
  _args?: Args;
  _returnType?: ReturnType;
};

export type FunctionArgs<_Ref = any> = Record<string, any>;
export type FunctionReturnType<_Ref = any> = any;

export interface PaginationOptions {
  numItems: number;
  cursor: string | null;
}

export interface PaginationResult<Item> {
  page: Item[];
  isDone: boolean;
  continueCursor: string;
}

export function defineTable(_schema: Record<string, any>): any {
  const table: any = {
    index: () => table,
    searchIndex: () => table,
    vectorIndex: () => table,
  };
  return table;
}

export function defineSchema(tables: Record<string, any>, _options?: any): any {
  return tables;
}
