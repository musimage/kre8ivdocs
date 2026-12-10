import type { Field } from '@prisma/client';
import { FieldType } from '@prisma/client';

import { ZCheckboxFieldMeta, ZTextFieldMeta } from '../../types/field-meta';
import { toCheckboxValue } from '../../universal/field-checkbox';

/**
 * KRE8ivU: staff type and check values straight into read-only fields on the
 * draft (fieldMeta). In v1 documents nothing copied those values into the
 * signed record, so checked boxes came back blank on the sealed PDF.
 *
 * Returns the customText a read-only staff field should carry, in the same
 * format the v1 signing view and v1 PDF renderer use, or null when the field
 * has no staff value.
 */
export const getStaffPrefillValue = (field: Pick<Field, 'type' | 'fieldMeta'>): string | null => {
  if (field.type === FieldType.TEXT) {
    const meta = ZTextFieldMeta.safeParse(field.fieldMeta);

    if (meta.success && meta.data.readOnly && (meta.data.text ?? '').trim()) {
      return meta.data.text ?? null;
    }

    return null;
  }

  if (field.type === FieldType.CHECKBOX) {
    const meta = ZCheckboxFieldMeta.safeParse(field.fieldMeta);

    if (!meta.success || !meta.data.readOnly) {
      return null;
    }

    const checked = (meta.data.values ?? [])
      .filter((value) => value.checked)
      .map((value) => (value.value.length > 0 ? value.value : `empty-value-${value.id}`));

    return checked.length > 0 ? toCheckboxValue(checked) : null;
  }

  return null;
};

/**
 * Guardian form (A.R.I.S.E. v7.0, template 1 and its demo copy) checkbox
 * positions, keyed "page:round(x):round(y)". Same keys as the Compass export.
 */
const GUARDIAN_FORM_CHECKBOXES: Record<string, string> = {
  '2:29:33': 'County',
  '2:43:33': 'County',
  '3:9:17': 'A. Emergency medical care',
  '3:23:17': 'A. Emergency medical care',
  '3:24:19': 'Known allergies',
  '3:41:19': 'Known allergies',
  '3:42:33': 'B. Transportation',
  '3:49:33': 'B. Transportation',
  '3:66:33': 'B. Transportation',
  '3:23:35': 'Pick up from',
  '3:32:35': 'Pick up from',
  '3:9:53': 'C. Sharing',
  '3:27:53': 'C. Sharing',
  '3:36:53': 'C. Sharing',
  '3:55:53': 'C. Sharing',
  '3:76:53': 'C. Sharing',
  '3:9:61': 'D. Photos, video and audio',
  '3:22:61': 'D. Photos, video and audio',
  '3:43:61': 'D. Photos, video and audio',
  '3:61:61': 'D. Photos, video and audio',
  '3:17:63': 'Name use',
  '3:28:63': 'Name use',
};

/** Sections staff must answer before a guardian form can be sent. */
const REQUIRED_GUARDIAN_FORM_SECTIONS = [
  'County',
  'A. Emergency medical care',
  'B. Transportation',
  'C. Sharing',
  'D. Photos, video and audio',
];

const checkboxKey = (field: Pick<Field, 'page' | 'positionX' | 'positionY'>) =>
  `${field.page}:${Math.round(Number(field.positionX))}:${Math.round(Number(field.positionY))}`;

/**
 * Returns the required guardian-form sections with no box checked. Returns an
 * empty list for any document that is not the guardian form.
 */
export const findMissingGuardianFormSections = (
  fields: Pick<Field, 'type' | 'fieldMeta' | 'page' | 'positionX' | 'positionY'>[],
): string[] => {
  const checkboxes = fields.filter((field) => field.type === FieldType.CHECKBOX);
  const matched = checkboxes.filter((field) => GUARDIAN_FORM_CHECKBOXES[checkboxKey(field)]);

  if (matched.length < 20) {
    return [];
  }

  const answered = new Set<string>();

  for (const field of matched) {
    const meta = ZCheckboxFieldMeta.safeParse(field.fieldMeta);

    if (meta.success && (meta.data.values ?? []).some((value) => value.checked)) {
      answered.add(GUARDIAN_FORM_CHECKBOXES[checkboxKey(field)]);
    }
  }

  return REQUIRED_GUARDIAN_FORM_SECTIONS.filter((section) => !answered.has(section));
};
