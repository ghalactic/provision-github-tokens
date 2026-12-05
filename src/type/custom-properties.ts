export type CustomPropertyCriteriaValue =
  | string
  | boolean
  | (string | boolean)[];

export type CustomPropertyCriteria = Record<
  string,
  CustomPropertyCriteriaValue
>;

export type CustomProperties = Record<
  string,
  string | readonly string[] | null
>;
