/* eslint-disable @typescript-eslint/no-explicit-any */
export type TableNames = string;

export type Id<TableName extends TableNames = TableNames> = string & {
  __tableName?: TableName;
};

export type Doc<TableName extends TableNames = TableNames> = Record<string, any> & {
  _id: Id<TableName>;
  _creationTime: number;
};

export type DataModel = Record<string, { document: Doc<string> }>;
