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

type SelectItems = NonNullable<ComponentProps<typeof Select>["items"]>;

/**
 * Base UI renders the raw value unless the items map is provided. With
 * `options` the map is built from the list; with `children` it is read back
 * from the `SelectItem` elements, so the trigger shows their label too.
 * Children that are not plain items (a Suspense boundary, another component)
 * are skipped: their labels are not known until they render.
 */
function itemsFromChildren(children: ReactNode): SelectItems | undefined {
  const items: { value: unknown; label: ReactNode }[] = [];

  const visit = (node: ReactNode) => {
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    if (!isValidElement<{ value?: unknown; children?: ReactNode }>(node)) {
      return;
    }
    if (node.type === Fragment) {
      visit(node.props.children);
      return;
    }
    if (node.type === SelectItem) {
      items.push({ value: node.props.value, label: node.props.children });
    }
  };

  visit(children);

  return items.length > 0 ? (items as SelectItems) : undefined;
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
        // Base UI renders the raw value unless the items map is provided:
        // without it the trigger shows the option id instead of its label
        const items = options
          ? options.map((option) => ({
              value: option.value,
              label: option.label,
            }))
          : itemsFromChildren(children);

        return (
          <Select
            items={items}
            value={field.value ?? EMPTY_SELECT_VALUE}
            onValueChange={(value) => {
              field.onChange(value);
              onValueChange?.(value);
            }}
            {...selectProps}
          >
            <SelectTrigger
              aria-required={required}
              aria-invalid={!!fieldState.error}
              data-invalid={!!fieldState.error}
              {...triggerProps}
            >
              {placeholder &&
              (field.value === EMPTY_SELECT_VALUE ||
                field.value === undefined ||
                field.value === null) ? (
                <SelectValue>{placeholder}</SelectValue>
              ) : (
                <SelectValue />
              )}
            </SelectTrigger>
            <SelectContent>
              {placeholder && (
                <SelectItem value={null} key="placeholder">
                  {placeholder}
                </SelectItem>
              )}
              {options
                ? options.map((option) => {
                    return (
                      <SelectItem key={option.value} value={option.value}>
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
