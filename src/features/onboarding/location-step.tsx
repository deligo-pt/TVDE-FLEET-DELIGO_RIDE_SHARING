"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Crosshair, MapPin } from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useTranslations } from "next-intl";
import * as z from "zod/mini";
import type { GeoPoint } from "@/types/common";
import { FormField } from "@/components/forms/form-field";
import { PinMap } from "@/components/map/lazy-map";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useOnboardingMutation } from "@/hooks/queries/onboarding";
import {
  DISTRICTS,
  PIN_MAX_DISTANCE_KM,
  districtByName,
  distanceKm,
  isInPortugal,
  nearestDistrict,
} from "@/lib/pt-places";
import { isServiceError } from "@/lib/service-error";
import { zPostalCode } from "@/lib/validators";
import { saveLocation } from "@/services/onboarding";
import { FormProblem, SaveButton, useErrorText, useSaveErrors, type ErrorKey } from "./form-parts";
import type { StepProps } from "./step-page";

const PORTUGAL: GeoPoint = { lat: 39.55, lng: -8.1 };

const schema = z.object({
  street: z.string().check(z.trim(), z.minLength(1, "required")),
  postalCode: zPostalCode(),
  city: z.string().check(z.trim(), z.minLength(1, "required")),
  district: z.string().check(z.minLength(1, "district")),
});
type Values = z.infer<typeof schema>;

/** Why the pin doesn't fit the address, or null. */
function pinProblem(pin: GeoPoint | undefined, district: string): ErrorKey | null {
  if (!pin) return "pinRequired";
  if (!isInPortugal(pin)) return "pinOutside";
  const d = districtByName(district);
  if (d && distanceKm(pin, d) > PIN_MAX_DISTANCE_KM) return "pinFar";
  return null;
}

/**
 * Step 5 (doc §5.1): head-office address and a map pin. "Find on map" puts
 * the pin on the district; the pin can then be dragged or the map clicked.
 * Address and pin must agree (checked here and again by the service).
 */
export function LocationStep({ view, onSaved }: StepProps) {
  const t = useTranslations("onboarding.fields");
  const tv = useTranslations("validation");
  const text = useErrorText();
  const { pin: savedPin, ...address } = view.location;
  const [pin, setPin] = useState<GeoPoint | undefined>(savedPin);
  const [center, setCenter] = useState<GeoPoint>(savedPin ?? PORTUGAL);
  const [zoom, setZoom] = useState(savedPin ? 15 : 6);
  const [pinError, setPinError] = useState<ErrorKey | null>(null);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      street: address.street,
      postalCode: address.postalCode,
      city: address.city,
      district: address.district,
    },
  });
  const district = useWatch({ control: form.control, name: "district" }) ?? "";
  const errors = useSaveErrors<keyof Values>({
    street: ["street", "required"],
    city: ["city", "required"],
    district: ["district", "district"],
    postalCode: ["postalCode", "postalCode"],
  });
  const save = useOnboardingMutation({
    mutationFn: saveLocation,
    onSuccess: onSaved,
    onError: (e) => {
      if (isServiceError(e) && e.field === "pin")
        return setPinError(pinProblem(pin, district) ?? "pinFar");
      errors.handle(e, (f, m) => form.setError(f, { message: m }));
    },
  });

  const findOnMap = () => {
    const d = districtByName(district);
    if (!d) return form.setError("district", { message: "district" });
    setPin({ lat: d.lat, lng: d.lng });
    setCenter({ lat: d.lat, lng: d.lng });
    setZoom(13);
    setPinError(null);
  };
  const nearest = pin && isInPortugal(pin) ? nearestDistrict(pin) : null;
  const mismatch = nearest && district && nearest.name !== district;
  const { register, formState } = form;

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit(
        (v) => {
          const problem = pinProblem(pin, v.district);
          setPinError(problem);
          if (problem) return;
          errors.setProblem(null);
          save.mutate({ ...v, pin });
        },
        () => setPinError(pinProblem(pin, district)),
      )}
      className="flex flex-col gap-4 py-4"
    >
      <FormProblem problem={errors.problem} />
      <FormField label={t("street")} error={text(formState.errors.street?.message)}>
        {(p) => <Input {...p} {...register("street")} autoComplete="street-address" />}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <FormField label={t("postalCode")} error={text(formState.errors.postalCode?.message)}>
          {(p) => (
            <Input
              {...p}
              {...register("postalCode")}
              autoComplete="postal-code"
              inputMode="numeric"
              placeholder="0000-000"
            />
          )}
        </FormField>
        <FormField label={t("city")} error={text(formState.errors.city?.message)}>
          {(p) => <Input {...p} {...register("city")} autoComplete="address-level2" />}
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t("district")} error={text(formState.errors.district?.message)}>
          {(p) => (
            <Controller
              control={form.control}
              name="district"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    id={p.id}
                    aria-invalid={p["aria-invalid"]}
                    aria-describedby={p["aria-describedby"]}
                    className="w-full"
                  >
                    <SelectValue placeholder={t("districtPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {DISTRICTS.map((d) => (
                      <SelectItem key={d.name} value={d.name}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          )}
        </FormField>
        <FormField label={t("country")}>
          {(p) => <Input {...p} value="Portugal" readOnly disabled />}
        </FormField>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-dense font-medium">{t("pin")}</p>
            <p className="text-caption">{t("pinHint")}</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={findOnMap}>
            <Crosshair aria-hidden />
            {t("findOnMap")}
          </Button>
        </div>
        <div
          className={`h-72 overflow-hidden rounded-xl border sm:h-80 ${pinError ? "border-destructive" : ""}`}
        >
          <PinMap
            pin={pin}
            center={center}
            zoom={zoom}
            label={t("pin")}
            onChange={(next) => {
              setPin(next);
              setPinError(null);
            }}
          />
        </div>
        <p className="text-caption flex flex-wrap items-center gap-x-3 gap-y-1" aria-live="polite">
          <span className="inline-flex items-center gap-1">
            <MapPin aria-hidden className="size-3.5" />
            {pin ? `${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}` : t("noPin")}
          </span>
          {mismatch && (
            <span className="inline-flex items-center gap-2">
              {t("pinNear", { district: nearest.name })}
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0"
                onClick={() => form.setValue("district", nearest.name, { shouldValidate: true })}
              >
                {t("useDistrict", { district: nearest.name })}
              </Button>
            </span>
          )}
        </p>
        {pinError && (
          <p className="text-caption text-destructive" role="alert">
            {tv(pinError)}
          </p>
        )}
      </div>
      <SaveButton pending={save.isPending} />
    </form>
  );
}
