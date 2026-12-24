"use client";

import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import {
  FileInput,
  FileInputDropzone,
  FileInputItem,
  FileInputItemRemove,
  FileInputList,
  FileInputTrigger,
  formatFileSize,
} from "@ui-sdk/react/file-input";
import { MAX_UPLOAD_MB } from "@/lib/utils/file-validation";
import { cn } from "cn";
import { FileText, Loader2, Trash2, Upload, X } from "lucide-react";
import { useCallback, useState } from "react";

const DEFAULT_ACCEPT =
  ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export interface FileUploadProps {
  /** Current file URL (for edit mode) */
  currentFileUrl?: string | null;
  /** Callback when a file is selected */
  onFileSelect: (file: File | null) => void;
  /** Callback when user wants to remove existing file */
  onRemoveExisting?: () => void;
  /** Whether the upload is in progress */
  isUploading?: boolean;
  /** Optional error message */
  error?: string;
  /** Label for the field */
  label?: string;
  /** Description for the field */
  description?: string;
  /** Accepted file extensions or MIME types */
  accept?: string;
  /** Maximum file size in bytes */
  maxSize?: number;
  /** Whether the field is disabled */
  disabled?: boolean;
  /** Whether the field is required */
  required?: boolean;
  showError?: boolean;
  className?: string;
  validateFile?: (file: File) => {
    valid: boolean;
    error?: string | undefined;
  };
  clickToUploadText?: string;
  orDragAndDropText?: string;
  fileTypesText?: string;
  invalidFileErrorText?: string;
  uploadingText?: string;
  viewCurrentFileText?: string;
  replaceText?: string;
}

export function FileUpload({
  currentFileUrl,
  onFileSelect,
  onRemoveExisting,
  isUploading = false,
  error,
  label = "Caricamento file",
  description = "Carica qui il tuo file.",
  accept = DEFAULT_ACCEPT,
  maxSize,
  disabled = false,
  required = false,
  className,
  validateFile,
  clickToUploadText = "Clicca per caricare",
  orDragAndDropText = "o trascina qui il file",
  fileTypesText = `PDF, DOC, DOCX (max ${MAX_UPLOAD_MB} MB)`,
  invalidFileErrorText = "File non valido",
  uploadingText = "Caricamento in corso...",
  viewCurrentFileText = "Vedi il file attuale",
  replaceText = "Sostituisci",
  showError = true,
}: FileUploadProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  const selectedFile = files[0] ?? null;
  const isDisabled = disabled || isUploading;

  const handleFilesChange = useCallback(
    (nextFiles: File[]) => {
      const next = nextFiles[0] ?? null;
      setValidationError(null);
      setFiles(next ? [next] : []);
      onFileSelect(next);
    },
    [onFileSelect],
  );

  const handleRemoveExisting = () => {
    onRemoveExisting?.();
    setValidationError(null);
    setFiles([]);
    onFileSelect(null);
  };

  const displayError = validationError || error;
  const hasExistingFile = Boolean(currentFileUrl) && !selectedFile;
  const hasSelectedFile = selectedFile !== null;

  const existingFileName = currentFileUrl
    ? decodeURIComponent(currentFileUrl.split("/").pop() || "curriculum")
    : null;

  return (
    <Field
      invalid={Boolean(displayError) || undefined}
      disabled={isDisabled}
      className={cn("flex flex-col gap-3", className)}
    >
      {label && (
        <FieldLabel>
          {label}
          {required && (
            <span aria-hidden className="ps-1 text-destructive">
              *
            </span>
          )}
        </FieldLabel>
      )}

      <FileInput
        accept={accept}
        maxSize={maxSize}
        value={files}
        disabled={isDisabled}
        required={required && !hasExistingFile}
        validate={
          validateFile
            ? (file) => {
                const res = validateFile(file);
                return res.valid ? undefined : res.error || invalidFileErrorText;
              }
            : undefined
        }
        onValueChange={handleFilesChange}
        onReject={(rejected) => {
          const reason = rejected[0]?.reasons[0];
          if (
            reason &&
            reason !== "file-type" &&
            reason !== "file-too-large" &&
            reason !== "file-too-small" &&
            reason !== "too-many-files"
          ) {
            setValidationError(reason);
          } else {
            setValidationError(invalidFileErrorText);
          }
        }}
        className="flex flex-col gap-2"
      >
        <FileInputDropzone
          className={cn(
            "bg-muted/50 shadow-sm border-2 border-dashed border-border/70 rounded-lg p-4 transition-all",
            "data-dragging:border-primary data-dragging:bg-primary/5 data-drag-reject:border-destructive data-drag-reject:bg-destructive/5",
            displayError && "border-destructive",
            isDisabled && "opacity-50 cursor-not-allowed",
            !isDisabled && "hover:bg-muted/80 hover:border-ring/30",
          )}
        >
          {isUploading ? (
            <div className="flex flex-col justify-center items-center py-4">
              <Loader2 className="mb-2 w-8 h-8 text-primary animate-spin" />
              <p className="text-muted-foreground text-sm">{uploadingText}</p>
            </div>
          ) : hasSelectedFile ? (
            <FileInputList aria-label={label} className="flex flex-col gap-2">
              <FileInputItem className="flex justify-between items-center gap-3">
                {({ file }) => (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText
                        className="w-8 h-8 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">
                          {file.name}
                        </p>
                        <p className="text-muted-foreground text-xs">
                          {formatFileSize(file.size)}
                        </p>
                      </div>
                    </div>
                    <FileInputItemRemove
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={disabled}
                        />
                      }
                    >
                      <X className="size-4" aria-hidden="true" />
                    </FileInputItemRemove>
                  </>
                )}
              </FileInputItem>
            </FileInputList>
          ) : hasExistingFile ? (
            <div className="flex justify-between items-center gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <FileText
                  className="w-8 h-8 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="font-medium text-sm truncate">
                    {existingFileName}
                  </p>
                  <a
                    href={currentFileUrl!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary text-xs hover:underline"
                  >
                    {viewCurrentFileText}
                  </a>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <FileInputTrigger
                  render={
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={disabled}
                    />
                  }
                >
                  <Upload className="mr-1 size-4" aria-hidden="true" />
                  {replaceText}
                </FileInputTrigger>
                {onRemoveExisting && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label="Rimuovi file attuale"
                    onClick={handleRemoveExisting}
                    disabled={disabled}
                    className="text-destructive hover:text-destructive"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col justify-center items-center py-4 text-center">
              <Upload
                className="mb-2 w-8 h-8 text-muted-foreground"
                aria-hidden="true"
              />
              <div className="flex flex-wrap justify-center items-center gap-1 text-muted-foreground text-sm">
                <FileInputTrigger
                  render={
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="px-0 h-auto font-medium text-primary"
                    />
                  }
                >
                  {clickToUploadText}
                </FileInputTrigger>
                <span>{orDragAndDropText}</span>
              </div>
              <p className="mt-1 text-muted-foreground text-xs">
                {fileTypesText}
              </p>
            </div>
          )}
        </FileInputDropzone>
      </FileInput>

      {description && !displayError && (
        <FieldDescription>{description}</FieldDescription>
      )}

      {showError && displayError && <FieldError>{displayError}</FieldError>}
    </Field>
  );
}
