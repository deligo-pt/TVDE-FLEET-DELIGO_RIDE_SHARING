"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import type { DocumentListParams, DocumentOwnerType } from "@/types/document";
import { qk } from "@/lib/query-keys";
import {
  getDocument,
  getDocumentCounts,
  getRequirements,
  listDocuments,
  uploadDocument,
  type UploadDocumentInput,
} from "@/services/documents";
import { useServiceMutation } from "./use-service-mutation";

export function useDocuments(params: DocumentListParams) {
  return useQuery({
    queryKey: qk.documents.list(params),
    queryFn: () => listDocuments(params),
    placeholderData: keepPreviousData,
  });
}

export function useDocument(id: string) {
  return useQuery({ queryKey: qk.documents.detail(id), queryFn: () => getDocument(id) });
}

export function useDocumentCounts() {
  return useQuery({ queryKey: qk.documents.counts(), queryFn: () => getDocumentCounts() });
}

export function useRequirements(ownerType: DocumentOwnerType, ownerId: string) {
  return useQuery({
    queryKey: qk.documents.requirements(ownerType, ownerId),
    queryFn: () => getRequirements(ownerType, ownerId),
  });
}

/** Upload or replace — refreshes every document query and the activity log. */
export function useUploadDocument(onDone?: () => void) {
  const t = useTranslations("documents.upload");
  return useServiceMutation({
    mutationFn: (input: UploadDocumentInput) => uploadDocument(input),
    invalidate: [qk.documents.all, qk.activity.all, qk.onboarding.all],
    onSuccess: () => {
      toast.success(t("sent"));
      onDone?.();
    },
  });
}
