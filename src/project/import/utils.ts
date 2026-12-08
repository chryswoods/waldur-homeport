import { difference, isNumber, uniq, uniqueId } from 'lodash-es';
import Papa from 'papaparse';
import { Offering } from 'waldur-js-client';

import { isFeatureVisible } from '@/features/connect';
import { ProjectFeatures } from '@/FeaturesEnums';

const TYPE_FIELD = 'type';
const ORG_FIELD = 'customer_uuid';
const PROJECT_FIELDS = [
  'name',
  isFeatureVisible(ProjectFeatures.show_description_in_create_dialog) &&
    'description',
  isFeatureVisible(ProjectFeatures.oecd_fos_2007_code) && 'oecd_fos_2007_code',
  isFeatureVisible(ProjectFeatures.show_industry_flag) && 'is_industry',
  isFeatureVisible(ProjectFeatures.show_type_in_create_dialog) &&
    'project_type',
  isFeatureVisible(ProjectFeatures.show_start_date_in_create_dialog) &&
    'start_date (yyyy-mm-dd)',
  isFeatureVisible(ProjectFeatures.show_end_date_in_create_dialog) &&
    'end_date (yyyy-mm-dd)',
].filter(Boolean);
const RESOURCE_FIELDS = [
  'name',
  'description',
  'end_date (yyyy-mm-dd)',
  'project_name',
  'offering_name',
  'plan_name',
];

const today = new Date();
const lastDayOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
const formatDate = (date) => date.toISOString().split('T')[0];

const COMMON_DEFAULTS = {
  oecd_fos_2007_code: '1.1',
  is_industry: 'false',
  project_type: 'Regular',
  'start_date (yyyy-mm-dd)': formatDate(today),
  'end_date (yyyy-mm-dd)': formatDate(lastDayOfMonth),
};

const FIELD_RULES = {
  project: {
    include: [...PROJECT_FIELDS],
    exclude: ['project_name', 'offering_name', 'plan_name'],
  },
  resource: {
    include: [...RESOURCE_FIELDS],
  },
};

const TYPE_DEFAULTS = {
  project: {
    name: 'Sample Project',
    description: 'Sample project description',
  },
  resource: {
    name: 'Sample Resource',
    description: 'Sample resource description',
    project_name: 'Sample Project',
  },
};

interface IField {
  field: string;
  idx: number;
}

const cleanHeaderFields = (fields: string[]) =>
  fields.map((field) => field.split('(')[0].trim());

const DATE_FIELDS = ['start_date', 'end_date'];

/**
 * A date as the file has it, as an ISO date. Spreadsheets rewrite
 * 2026-12-01 in the user's locale on saving, so a day-first date —
 * 01/12/2026 or 1.12.2026 — is read too. Anything else is left as it is,
 * for the preview to flag.
 */
export const importDate = (value: unknown) => {
  if (typeof value !== 'string') return value;
  const match = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*$/.exec(value);
  if (!match) return value.trim();
  const [, day, month, year] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
};

const parseValue = (value) => {
  if (['true', 'TRUE'].includes(value)) return true;
  if (['false', 'FALSE'].includes(value)) return false;
  if (isNumber(value)) return Number(value);
  return value;
};

export const parseProjectsAndResourcesFile = (file: File) => {
  return new Promise<any>((resolve, reject) =>
    Papa.parse(file, {
      skipEmptyLines: true,
      complete: function (results: { data: Array<Array<string>> }) {
        if (Array.isArray(results?.data) && Array.isArray(results?.data[0])) {
          const header = cleanHeaderFields(results.data[0]);
          // Read data based on headers dynamically
          const projectHeaderFields = cleanHeaderFields(PROJECT_FIELDS);
          const projectFields = header.reduce<IField[]>((acc, field, idx) => {
            if (projectHeaderFields.includes(field)) {
              acc.push({ field, idx });
            }
            return acc;
          }, []);
          const diffFields = difference(
            projectHeaderFields,
            cleanHeaderFields(RESOURCE_FIELDS),
          );
          const resourceFields = header.reduce<IField[]>((acc, field, idx) => {
            if (!diffFields.includes(field) && field !== 'type') {
              acc.push({ field, idx });
            }
            return acc;
          }, []);

          const rows = results.data.slice(1);

          const typeIndex = header.indexOf('type');

          // If type is not exist, it means all rows are projects
          const projectRows =
            typeIndex === -1
              ? rows
              : rows.filter((row) => row[typeIndex] === 'project');

          const projects = projectRows.map((row) => {
            const projectName = row[header.indexOf('name')];
            // Extract project rows
            const projectData: Record<string, any> = {
              uuid: uniqueId(),
            };
            projectFields.forEach(({ field, idx }) => {
              projectData[field] = DATE_FIELDS.includes(field)
                ? importDate(row[idx])
                : parseValue(row[idx]);
            });
            // add customer_uuid if it exists
            const customerIndex = header.indexOf('customer_uuid');
            if (customerIndex !== -1) {
              projectData.customer_uuid = row[customerIndex];
            }
            if (typeIndex >= 0) {
              // Find the resources of this project
              const resources = rows
                .filter(
                  (r) =>
                    r[typeIndex] === 'resource' &&
                    r[header.indexOf('project_name')] === projectName,
                )
                .map((resourceRow) => {
                  const resourceData: Record<string, any> = {
                    uuid: uniqueId(),
                  };
                  const limits: Record<string, any> = {};
                  const attributes: Record<string, any> = {};
                  resourceFields.forEach(({ field, idx }) => {
                    const value = DATE_FIELDS.includes(field)
                      ? importDate(resourceRow[idx])
                      : parseValue(resourceRow[idx]);
                    // Set name, description and end_date
                    if (['name', 'description', 'end_date'].includes(field)) {
                      if (value) {
                        attributes[field] = value;
                        resourceData[field] = value;
                      }
                    } else if (String(field).endsWith('_limit')) {
                      // Components
                      limits[field.substring(0, field.lastIndexOf('_limit'))] =
                        value;
                    } else if (RESOURCE_FIELDS.includes(field)) {
                      // Resource fields
                      resourceData[field] = value;
                    } else {
                      // Attributes
                      attributes[field] = value;
                    }
                  });
                  return { ...resourceData, limits, attributes };
                });
              return {
                ...projectData,
                resources,
              };
            }
            return projectData;
          });

          resolve(projects);
        }
        resolve([]);
      },
      error: function (error) {
        reject(error);
      },
    }),
  );
};

/** The components an order sets an amount of: those billed by limit. */
const limitComponentTypes = (offering: Offering) =>
  (offering.components ?? [])
    .filter((component) => component.billing_type === 'limit')
    .map((component) => component.type);

/** What the offering's order form asks for, as the order's attributes. */
const orderOptionKeys = (offering: Offering) =>
  (offering.options?.order ?? []).filter(
    (key) => offering.options.options?.[key] && !RESOURCE_FIELDS.includes(key),
  );

/**
 * A resource row's limits as an order takes them: only components billed by
 * limit, and only amounts given. A template could carry a column for a
 * usage-billed component, and the backend refuses the whole order for it
 * ("Invalid types: node").
 */
export const orderLimits = (
  limits: Record<string, unknown> | undefined,
  offering: Offering,
) => {
  const types = limitComponentTypes(offering);
  return Object.fromEntries(
    Object.entries(limits ?? {}).filter(
      ([type, value]) =>
        types.includes(type) && value !== '' && value !== undefined,
    ),
  );
};

/**
 * A resource row's attributes as an order takes them: numeric options as
 * numbers, and empty cells left out, so the backend applies its default.
 */
export const orderAttributes = (
  attributes: Record<string, unknown> | undefined,
  offering: Offering,
) =>
  Object.fromEntries(
    Object.entries(attributes ?? {})
      .filter(([, value]) => value !== '' && value !== undefined)
      .map(([key, value]) => {
        const type = offering.options?.options?.[key]?.type;
        const number = Number(value);
        return ['integer', 'money'].includes(type) &&
          typeof value === 'string' &&
          Number.isFinite(number)
          ? [key, number]
          : [key, value];
      }),
  );

/**
 * Generate template data for projects and resources
 */
export const generateTemplateData = (
  customerUuid?: string,
  offering?: Offering,
) => {
  if (!offering) {
    const fields = [!customerUuid && ORG_FIELD, ...PROJECT_FIELDS].filter(
      Boolean,
    );

    const createProjectRow = () => {
      return fields.map((field) => {
        if (field === ORG_FIELD)
          return customerUuid || 'your-customer-uuid-here';
        if (COMMON_DEFAULTS[field]) return COMMON_DEFAULTS[field];
        if (field === 'name') return 'Sample Project';
        if (field === 'description') return 'Sample project description';
        return '';
      });
    };

    return {
      fields,
      data: [createProjectRow()],
    };
  }
  // Generate template file for projects with resources
  const fixedFields = uniq([
    TYPE_FIELD,
    !customerUuid && ORG_FIELD,
    ...PROJECT_FIELDS,
    ...RESOURCE_FIELDS,
  ]);

  const allFields = uniq(
    fixedFields.concat(
      limitComponentTypes(offering).map((type) => type + '_limit'),
      Object.keys(offering.attributes ?? {}),
      orderOptionKeys(offering),
    ),
  ).filter(Boolean);

  const createRow = (type, overrides = {}) => {
    const rules = FIELD_RULES[type];

    return allFields.map((field) => {
      if (field === TYPE_FIELD) return type;
      if (field === ORG_FIELD) return customerUuid || 'your-customer-uuid-here';

      // Check if field should be excluded for this type
      if (rules.exclude?.includes(field)) return '';

      if (TYPE_DEFAULTS[type]?.[field]) return TYPE_DEFAULTS[type][field];

      if (COMMON_DEFAULTS[field]) return COMMON_DEFAULTS[field];

      // Fill sample data depending on whether it's a resource or a project field
      if (type === 'resource') {
        if (field === 'offering_name')
          return offering.name || 'Sample Offering Name';
        if (field === 'plan_name')
          return offering.plans?.[0]?.name || 'Sample Plan';
        if (field.endsWith('_limit')) return '1';
        if (orderOptionKeys(offering).includes(field)) {
          return offering.options.options[field].default ?? '';
        }
        if (
          offering.attributes &&
          Object.keys(offering.attributes).includes(field)
        ) {
          return 'sample_value';
        }
      }

      if (type === 'project') {
        if (field.endsWith('_limit')) return '';
        if (orderOptionKeys(offering).includes(field)) return '';
        if (
          offering.attributes &&
          Object.keys(offering.attributes).includes(field)
        )
          return '';
      }

      if (overrides[field] !== undefined) return overrides[field];

      return '';
    });
  };

  const sampleData = [createRow('project'), createRow('resource')];

  return {
    fields: allFields,
    data: sampleData,
  };
};

export const cleanObjectEmptyFields = (obj) => {
  Object.keys(obj).forEach(
    (key) => ['', null, undefined].includes(obj[key]) && delete obj[key],
  );
  return obj;
};
