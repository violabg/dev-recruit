"use client";

import * as React from "react";
import {
  PasswordInput as PasswordInputPrimitive,
  PasswordInputControl,
  PasswordInputToggle,
} from "@ui-sdk/react/password-input";
import { cn } from "cn";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import { inputCustomClass } from "@/components/ui/ui-customizations";

export type PasswordInputProps = Omit<
  React.ComponentProps<typeof PasswordInputControl>,
  "defaultValue" | "value" | "name" | "disabled" | "required" | "readOnly" | "autoComplete"
> &
  Pick<
    React.ComponentProps<typeof PasswordInputPrimitive>,
    | "value"
    | "defaultValue"
    | "onValueChange"
    | "visible"
    | "defaultVisible"
    | "onVisibleChange"
    | "autoComplete"
    | "name"
    | "form"
    | "required"
    | "disabled"
    | "readOnly"
    | "controller"
  >;

export default function PasswordInput({
  className,
  value,
  defaultValue,
  onValueChange,
  visible,
  defaultVisible,
  onVisibleChange,
  autoComplete,
  name,
  form,
  required,
  disabled,
  readOnly,
  controller,
  placeholder = "Password",
  ...controlProps
}: PasswordInputProps) {
  return (
    <PasswordInputPrimitive
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      visible={visible}
      defaultVisible={defaultVisible}
      onVisibleChange={onVisibleChange}
      autoComplete={autoComplete}
      name={name}
      form={form}
      required={required}
      disabled={disabled}
      readOnly={readOnly}
      controller={controller}
      className="relative w-full"
    >
      <PasswordInputControl
        placeholder={placeholder}
        className={cn(
          "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 pe-12 text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
          inputCustomClass,
          className,
        )}
        {...controlProps}
      />
      <PasswordInputToggle
        aria-label="Mostra password"
        className="focus:z-10 absolute inset-y-0 end-0 flex justify-center items-center hover:bg-accent disabled:opacity-50 focus-visible:border-ring rounded-e-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50 w-10 h-full text-muted-foreground/80 hover:text-foreground transition-colors duration-200 disabled:cursor-not-allowed disabled:pointer-events-none"
      >
        {(state) =>
          state.visible ? (
            <EyeOffIcon size={16} aria-hidden="true" />
          ) : (
            <EyeIcon size={16} aria-hidden="true" />
          )
        }
      </PasswordInputToggle>
    </PasswordInputPrimitive>
  );
}
