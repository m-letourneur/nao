export interface NaoQueryRequest {
  query: string;
  project?: string;
  database?: string;
}

export interface NaoQueryResponse {
  answer: string;
  sql?: string;
  results?: any[];
  visualization?: {
    type: string;
    data: any;
  };
  error?: string;
}

export interface NaoDatabase {
  name: string;
  type: string;
  tables?: string[];
}

export interface NaoProject {
  name: string;
  description?: string;
  databases: string[];
}

export interface NaoSchemaTable {
  name: string;
  columns: NaoSchemaColumn[];
}

export interface NaoSchemaColumn {
  name: string;
  type: string;
  nullable: boolean;
  primaryKey?: boolean;
  foreignKey?: {
    table: string;
    column: string;
  };
}

export interface NaoSchema {
  database: string;
  tables: NaoSchemaTable[];
}
