import type {
  CustomProperties,
  CustomPropertyCriteria,
} from "./type/custom-properties.js";

export function isCustomPropertiesMatch(
  criteria: CustomPropertyCriteria,
  properties: CustomProperties,
): boolean {
  for (const name in criteria) {
    const propertyValue = findCustomPropertyValue(properties, name);

    if (propertyValue == null) return false;

    const criterion = criteria[name];
    const values = Array.isArray(criterion) ? criterion : [criterion];

    if (!anyCustomPropertyValueMatches(propertyValue, values)) return false;
  }

  return true;
}

function findCustomPropertyValue(
  properties: CustomProperties,
  name: string,
): string | readonly string[] | null | undefined {
  const folded = name.toLowerCase();

  for (const propertyName in properties) {
    if (propertyName.toLowerCase() === folded) return properties[propertyName];
  }

  return undefined;
}

function anyCustomPropertyValueMatches(
  propertyValue: string | readonly string[],
  values: (string | boolean)[],
): boolean {
  const candidates: readonly string[] = Array.isArray(propertyValue)
    ? propertyValue
    : [propertyValue];

  for (const candidate of candidates) {
    const folded = candidate.toLowerCase();

    for (const value of values) {
      if (folded === String(value).toLowerCase()) return true;
    }
  }

  return false;
}
