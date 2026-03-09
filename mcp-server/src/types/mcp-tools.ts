export interface NaoQueryToolInput {
  query: string;
  project?: string;
  database?: string;
}

export interface NaoQueryToolOutput {
  answer: string;
  sql?: string;
  results?: any[];
  visualization?: {
    type: string;
    data: any;
  };
  error?: string;
}

export interface NaoListDatabasesToolOutput {
  databases: Array<{
    name: string;
    type: string;
    tables?: string[];
  }>;
}

export interface NaoGetSchemaToolInput {
  database: string;
}

export interface NaoGetSchemaToolOutput {
  database: string;
  tables: Array<{
    name: string;
    columns: Array<{
      name: string;
      type: string;
      nullable: boolean;
      primaryKey?: boolean;
      foreignKey?: {
        table: string;
        column: string;
      };
    }>;
  }>;
}
