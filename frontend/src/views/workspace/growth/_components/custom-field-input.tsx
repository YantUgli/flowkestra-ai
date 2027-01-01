import type { KeyboardEvent } from "react";
import {
  MAX_CONTACT_CUSTOM_FIELD_VALUE_LENGTH,
  type ContactFieldDefinition,
  type ContactFieldType,
} from "@/convex/lib/crm/shared.ts";
import { Input } from "@/components/ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { cn } from "@/lib/utils.ts";

const CLEAR_SELECT_VALUE = "__clear__";

const INPUT_PROPS_BY_TYPE: Record<
  Exclude<ContactFieldType, "select">,
  {
    inputType: string;
    maxLength?: number;
    placeholder?: string;
    step?: string;
  }
> = {
  text: {
    inputType: "text",
    maxLength: MAX_CONTACT_CUSTOM_FIELD_VALUE_LENGTH,
  },
  number: {
    inputType: "number",
    step: "any",
  },
  date: {
    inputType: "date",
  },
  url: {
    inputType: "url",
    maxLength: MAX_CONTACT_CUSTOM_FIELD_VALUE_LENGTH,
    placeholder: "https://...",
  },
};

export type CustomFieldInputProps = {
  definition: ContactFieldDefinition;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
  id?: string;
  disabled?: boolean;
  className?: string;
};

/**
 * Shared input/select control for workspace-defined CRM custom contact fields.
 */
export function CustomFieldInput({
  definition,
  value,
  onChange,
  onBlur,
  onKeyDown,
  id,
  disabled,
  className,
}: CustomFieldInputProps) {
  if (definition.type === "select") {
    const configuredOptions = (definition.options ?? []).filter(
      (opt) => opt !== CLEAR_SELECT_VALUE,
    );
    const options =
      value && value !== CLEAR_SELECT_VALUE && !configuredOptions.includes(value)
        ? [...configuredOptions, value]
        : configuredOptions;

    return (
      <Select
        value={value}
        disabled={disabled}
        onValueChange={(next) =>
          onChange(next === CLEAR_SELECT_VALUE ? "" : next)
        }
      >
        <SelectTrigger
          id={id}
          aria-label={definition.label}
          className={cn("w-full", className)}
        >
          <SelectValue placeholder="Select..." />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={CLEAR_SELECT_VALUE}>— Clear —</SelectItem>
          {options.map((opt) => (
            <SelectItem key={opt} value={opt}>
              {opt}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  const meta = INPUT_PROPS_BY_TYPE[definition.type];
  return (
    <Input
      id={id}
      type={meta.inputType}
      maxLength={meta.maxLength}
      step={meta.step}
      placeholder={meta.placeholder}
      aria-label={definition.label}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      className={className}
    />
  );
}
