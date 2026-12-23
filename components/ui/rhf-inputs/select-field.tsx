import { type ListData } from "@ui-sdk/react/select";
import {
  Fragment,
  isValidElement,
  type ComponentProps,
  type ReactNode,
  type RefAttributes,
} from "react";
import { FieldValues } from "react-hook-form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../select";
import { BaseController, BaseControllerProps } from "./base-controller";

const EMPTY_SELECT_VALUE = "";

type SelectOption = {
  value: string;
  label: string;
  leading?: ReactNode;
};

type SelectItems = ListData<string>;

/**
 * UI SDK renders labels before the popup opens when `items` is provided on
 * `Select`. With `options` the list is built directly; with `children` it is
 * read back from the `SelectItem` elements so the trigger shows their label
 * immediately on initial render.
 */
function itemsFromChildren(children: ReactNode): SelectItems | undefined {
  const items: { value: string; label: string }[] = [];

  const visit = (node: ReactNode) => {
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (!isValidElement<{ value?: unknown; label?: string; children?: ReactNode }>(node)) {
      return;
    }
    if (node.type === Fragment) {
      visit(node.props.children);
      return;
    }
    if (node.type === SelectItem && typeof node.props.value === "string") {
      const label =
        node.props.label ??
        (typeof node.props.children === "string"
          ? node.props.children
          : node.props.value);
      items.push({ value: node.props.value, label });
    }
  };

  visit(children);

  return items.length > 0 ? items : undefined;
}

type FieldSelectProps<T extends FieldValues> = {
  placeholder?: string;
  onValueChange?: (value: string | null) => void;
  selectProps?: React.ComponentProps<typeof Select>;
  triggerProps?: React.ComponentProps<typeof SelectTrigger> &
    RefAttributes<HTMLButtonElement> & {
      size?: "sm" | "default";
    };
} & Omit<BaseControllerProps<T>, "children"> &
  (
    | {
        options: SelectOption[];
        children?: never;
      }
    | {
        options?: never;
        children: ReactNode;
      }
  );

export function SelectField<T extends FieldValues>({
  control,
  name,
  label,
  description,
  disableFieldError = false,
  options,
  placeholder,
  onValueChange,
  triggerProps,
  children,
  required,
  ...selectProps
}: FieldSelectProps<T>) {
  return (
    <BaseController
      control={control}
      name={name}
      label={label}
      required={required}
      description={description}
      disableFieldError={disableFieldError}
    >
      {({ field, fieldState }) => {
        const items = options
          ? options.map((option) => ({
              value: option.value,
              label: option.label,
            }))
          : itemsFromChildren(children);

        const currentValue =
          field.value === EMPTY_SELECT_VALUE ||
          field.value === undefined ||
          field.value === null
            ? null
            : String(field.value);

        // An empty value shows what the empty option says, never a blank control
        const emptyLabel =
          placeholder ?? options?.find((option) => option.value === "")?.label;

        return (
          <Select
            items={items}
            placeholder={emptyLabel}
            value={currentValue}
            onValueChange={(value) => {
              const next = value === EMPTY_SELECT_VALUE ? null : value;
              field.onChange(next);
              onValueChange?.(next);
            }}
            {...selectProps}
          >
            <SelectTrigger
              aria-labelledby={label ? `${field.name}-label` : undefined}
              aria-required={required}
              aria-invalid={!!fieldState.error}
              data-invalid={!!fieldState.error}
              {...triggerProps}
            >
              <SelectValue placeholder={emptyLabel} />
            </SelectTrigger>
            <SelectContent>
              {placeholder && (
                <SelectItem
                  value={EMPTY_SELECT_VALUE}
                  label={placeholder}
                  key="placeholder"
                >
                  {placeholder}
                </SelectItem>
              )}
              {options
                ? options.map((option) => {
                    return (
                      <SelectItem
                        key={option.value}
                        value={option.value}
                        label={option.label}
                      >
                        {option.leading ? (
                          <span className="flex items-center gap-2">
                            {option.leading}
                            <span>{option.label}</span>
                          </span>
                        ) : (
                          option.label
                        )}
                      </SelectItem>
                    );
                  })
                : children}
            </SelectContent>
          </Select>
        );
      }}
    </BaseController>
  );
}
