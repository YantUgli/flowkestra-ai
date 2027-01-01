/* eslint-disable @typescript-eslint/no-explicit-any */
export class ConvexError<T = unknown> extends Error {
  data: T;
  constructor(data: T) {
    const msg =
      typeof data === "string"
        ? data
        : data && typeof data === "object" && "message" in data
          ? String((data as { message: unknown }).message)
          : "Request failed";
    super(msg);
    this.name = "ConvexError";
    this.data = data;
  }
}

export type Infer<T = any> = T extends { __type: infer U } ? U : any;

const makeValidator = (): any => ({
  isOptional: "optional",
});

export const v = {
  string: () => makeValidator(),
  number: () => makeValidator(),
  boolean: () => makeValidator(),
  null: () => makeValidator(),
  any: () => makeValidator(),
  bytes: () => makeValidator(),
  int64: () => makeValidator(),
  float64: () => makeValidator(),
  id: (_tableName?: string) => makeValidator(),
  literal: (_value: any) => makeValidator(),
  union: (..._validators: any[]) => makeValidator(),
  object: (_fields: Record<string, any>) => makeValidator(),
  array: (_validator: any) => makeValidator(),
  record: (_keys: any, _values: any) => makeValidator(),
  optional: (_validator: any) => makeValidator(),
  nullable: (_validator: any) => makeValidator(),
};
