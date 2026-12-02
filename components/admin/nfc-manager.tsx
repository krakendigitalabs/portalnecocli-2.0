"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { createNfcTagAction, updateNfcTagAction } from "@/app/actions/nfc";
import {
  buildNfcPermanentUrl,
  getNfcHubActionConfig,
  NFC_DEFAULT_HUB_ACTIONS,
  NFC_PRESET_LABELS,
} from "@/lib/nfc/presets";
import {
  buildQrPngDataUrl,
  buildQrPreviewDataUrl,
  buildQrSvg,
  downloadHref,
  downloadSvg,
} from "@/lib/nfc/qr";
import {
  NFC_FORMATS,
  NFC_HUB_ACTION_IDS,
  NFC_PRESETS,
  type NfcFormat,
  type NfcHubActionId,
  type NfcPreset,
  type NfcTag,
} from "@/types/nfc";

type NfcManagerProps = { tags: NfcTag[] };

type FormState = {
  code: string;
  label: string;
  format: NfcFormat;
  ownerName: string;
  preset: NfcPreset;
  targetUrl: string;
  hubActions: NfcHubActionId[];
  active: boolean;
};

const FORMAT_LABEL: Record<NfcFormat, string> = { card: "Tarjeta NFC", keychain: "Llavero NFC" };
const FORMAT_PREFIX: Record<NfcFormat, string> = { card: "t", keychain: "k" };
const inputClass =
  "w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm text-ink focus:border-teal focus:outline-none";

function suggestCode(format: NfcFormat, tags: NfcTag[]): string {
  const prefix = FORMAT_PREFIX[format];
  const pattern = new RegExp(`^${prefix}(\\d+)$`);
  const max = tags.reduce((acc, tag) => {
    const match = pattern.exec(tag.code);

    return match ? Math.max(acc, Number(match[1])) : acc;
  }, 0);

  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}

function emptyForm(format: NfcFormat, tags: NfcTag[]): FormState {
  return {
    code: suggestCode(format, tags),
    label: "",
    format,
    ownerName: "",
    preset: "hub_completo",
    targetUrl: "/",
    hubActions: NFC_DEFAULT_HUB_ACTIONS,
    active: true,
  };
}

function formFromTag(tag: NfcTag): FormState {
  return {
    code: tag.code,
    label: tag.label,
    format: tag.format,
    ownerName: tag.ownerName,
    preset: tag.preset,
    targetUrl: tag.targetUrl,
    hubActions: tag.hubActions.length ? tag.hubActions : NFC_DEFAULT_HUB_ACTIONS,
    active: tag.active,
  };
}

function formatDate(iso: string | null): string {
  return iso
    ? new Date(iso).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })
    : "—";
}

type TagFormProps = {
  form: FormState;
  onChange: (next: FormState) => void;
  isEditing: boolean;
  onFormatChange?: (format: NfcFormat) => void;
};

function TagFields({ form, onChange, isEditing, onFormatChange }: TagFormProps) {
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    onChange({ ...form, [key]: value });
  const hubConfigs = getNfcHubActionConfig();

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <label className="space-y-1 text-xs font-semibold text-ink/70">
        Formato
        <select
          className={inputClass}
          value={form.format}
          disabled={isEditing}
          onChange={(event) => {
            const format = event.target.value as NfcFormat;

            set("format", format);
            onFormatChange?.(format);
          }}
        >
          {NFC_FORMATS.map((format) => (
            <option key={format} value={format}>
              {FORMAT_LABEL[format]}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1 text-xs font-semibold text-ink/70">
        Código (permanente)
        <input
          className={inputClass}
          value={form.code}
          disabled={isEditing}
          onChange={(event) => set("code", event.target.value.toLowerCase())}
        />
      </label>
      <label className="space-y-1 text-xs font-semibold text-ink/70">
        Nombre / ubicación
        <input
          className={inputClass}
          value={form.label}
          placeholder="Llavero Conductor #01"
          onChange={(event) => set("label", event.target.value)}
        />
      </label>
      <label className="space-y-1 text-xs font-semibold text-ink/70">
        Dueño (comercio, hotel, conductor)
        <input
          className={inputClass}
          value={form.ownerName}
          placeholder="Hotel Ibiza"
          onChange={(event) => set("ownerName", event.target.value)}
        />
      </label>
      <label className="space-y-1 text-xs font-semibold text-ink/70">
        Acceso rápido
        <select
          className={inputClass}
          value={form.preset}
          onChange={(event) => set("preset", event.target.value as NfcPreset)}
        >
          {NFC_PRESETS.map((preset) => (
            <option key={preset} value={preset}>
              {NFC_PRESET_LABELS[preset]}
            </option>
          ))}
        </select>
      </label>
      {form.preset === "custom" && (
        <label className="space-y-1 text-xs font-semibold text-ink/70">
          URL de destino (/ruta o https://)
          <input
            className={inputClass}
            value={form.targetUrl}
            onChange={(event) => set("targetUrl", event.target.value)}
          />
        </label>
      )}
      {form.preset === "hub_completo" && (
        <fieldset className="space-y-1 text-xs font-semibold text-ink/70 md:col-span-2">
          <legend>Accesos visibles en /tap</legend>
          <div className="flex flex-wrap gap-3">
            {NFC_HUB_ACTION_IDS.map((id) => (
              <label key={id} className="flex items-center gap-1.5 font-normal">
                <input
                  type="checkbox"
                  checked={form.hubActions.includes(id)}
                  onChange={(event) =>
                    set(
                      "hubActions",
                      event.target.checked
                        ? [...form.hubActions, id]
                        : form.hubActions.filter((item) => item !== id),
                    )
                  }
                />
                {hubConfigs[id].label}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label className="flex items-center gap-2 text-sm font-semibold text-ink">
        <input
          type="checkbox"
          checked={form.active}
          onChange={(event) => set("active", event.target.checked)}
        />
        Activo
      </label>
    </div>
  );
}

function QrPanel({ tag }: { tag: NfcTag }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [withLabel, setWithLabel] = useState(true);
  const url = buildNfcPermanentUrl(tag.code);

  useEffect(() => {
    let cancelled = false;

    buildQrPreviewDataUrl(tag.code).then((dataUrl) => {
      if (!cancelled) {
        setPreview(dataUrl);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [tag.code]);

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-ink/10 bg-white p-5 shadow-soft sm:flex-row">
      {preview ? (
        // biome-ignore lint/performance/noImgElement: data URL local generado por qrcode
        <img src={preview} alt={`QR ${tag.code}`} width={160} height={160} className="rounded-xl" />
      ) : (
        <div className="h-40 w-40 animate-pulse rounded-xl bg-mist" />
      )}
      <div className="space-y-3">
        <p className="text-sm font-bold text-ink">
          {tag.label} · <span className="font-mono">{tag.code.toUpperCase()}</span>
        </p>
        <p className="break-all font-mono text-xs text-ink/60">{url}</p>
        <label className="flex items-center gap-2 text-xs text-ink/70">
          <input
            type="checkbox"
            checked={withLabel}
            onChange={(event) => setWithLabel(event.target.checked)}
          />
          Etiqueta con código en el PNG
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-xl bg-teal px-3 py-2 text-xs font-semibold text-white"
            onClick={async () => downloadSvg(await buildQrSvg(tag.code), `${tag.code}.svg`)}
          >
            Descargar SVG
          </button>
          <button
            type="button"
            className="rounded-xl bg-green px-3 py-2 text-xs font-semibold text-white"
            onClick={async () =>
              downloadHref(await buildQrPngDataUrl(tag.code, withLabel), `${tag.code}-1024.png`)
            }
          >
            Descargar PNG HD (1024×1024)
          </button>
        </div>
      </div>
    </div>
  );
}

export function NfcManager({ tags }: NfcManagerProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [createForm, setCreateForm] = useState<FormState>(() => emptyForm("keychain", tags));
  const [editForm, setEditForm] = useState<FormState | null>(null);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [printCodes, setPrintCodes] = useState<string[]>([]);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const selectedTag = useMemo(
    () => tags.find((tag) => tag.code === selectedCode) ?? null,
    [tags, selectedCode],
  );

  const submit = (form: FormState, intent: "create" | "update") =>
    startTransition(async () => {
      const action = intent === "create" ? createNfcTagAction : updateNfcTagAction;
      const result = await action({ ...form, mode: "redirect" });

      if (result.success) {
        setMessage({ ok: true, text: "Guardado correctamente." });

        if (intent === "create") {
          setSelectedCode(form.code);
          setCreateForm(emptyForm(form.format, [...tags, { code: form.code } as NfcTag]));
        } else {
          setEditForm(null);
        }

        router.refresh();
      } else {
        setMessage({ ok: false, text: result.error });
      }
    });

  const copyUrl = async (code: string) => {
    await navigator.clipboard.writeText(buildNfcPermanentUrl(code));
    setMessage({ ok: true, text: `URL de ${code.toUpperCase()} copiada.` });
  };

  const printSize = printCodes.every(
    (code) => tags.find((tag) => tag.code === code)?.format === "card",
  )
    ? "card"
    : "keychain";

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-ink/10 bg-white p-5 shadow-soft">
        <h2 className="text-lg font-bold text-ink">Nuevo Tag NFC / QR</h2>
        <p className="mb-4 text-sm text-ink/60">
          El código nunca cambia: el destino se edita cuando quieras.
        </p>
        <TagFields
          form={createForm}
          isEditing={false}
          onChange={setCreateForm}
          onFormatChange={(format) =>
            setCreateForm((current) => ({ ...current, code: suggestCode(format, tags), format }))
          }
        />
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={pending}
            onClick={() => submit(createForm, "create")}
            className="rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Crear tag
          </button>
          <button
            type="button"
            onClick={() => copyUrl(createForm.code)}
            className="rounded-xl border border-ink/15 px-4 py-2 text-sm font-semibold text-ink"
          >
            Copiar URL permanente
          </button>
          <span className="font-mono text-xs text-ink/50">
            {buildNfcPermanentUrl(createForm.code)}
          </span>
        </div>
        {message && (
          <p className={`mt-3 text-sm font-semibold ${message.ok ? "text-teal" : "text-coral"}`}>
            {message.text}
          </p>
        )}
      </section>

      {selectedTag && <QrPanel tag={selectedTag} />}

      <section className="rounded-2xl border border-ink/10 bg-white p-5 shadow-soft">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-ink">Tags existentes ({tags.length})</h2>
          {printCodes.length > 0 && (
            <a
              href={`/admin/nfc/print?codes=${printCodes.join(",")}&size=${printSize}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl bg-gold px-4 py-2 text-sm font-semibold text-ink"
            >
              Hoja imprimible ({printCodes.length})
            </a>
          )}
        </div>
        <div className="space-y-3">
          {tags.length === 0 && <p className="text-sm text-ink/60">Aún no hay tags creados.</p>}
          {tags.map((tag) => (
            <article key={tag.code} className="rounded-xl border border-ink/10 p-4">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="checkbox"
                  aria-label={`Imprimir ${tag.code}`}
                  checked={printCodes.includes(tag.code)}
                  onChange={(event) =>
                    setPrintCodes((current) =>
                      event.target.checked
                        ? [...current, tag.code]
                        : current.filter((code) => code !== tag.code),
                    )
                  }
                />
                <span className="font-mono text-sm font-bold text-ink">
                  {tag.code.toUpperCase()}
                </span>
                <span className="text-xs text-ink/60">{FORMAT_LABEL[tag.format]}</span>
                <span className="text-sm text-ink">{tag.ownerName}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    tag.active ? "bg-teal/10 text-teal" : "bg-ink/10 text-ink/60"
                  }`}
                >
                  {tag.active ? "Activo" : "Inactivo"}
                </span>
                <span className="text-xs text-ink/60">
                  {tag.scans} escaneos · último: {formatDate(tag.lastScannedAt)}
                </span>
              </div>
              <p className="mt-2 break-all text-xs text-ink/60">
                Destino: {tag.mode === "hub" ? "/tap (menú rápido)" : tag.targetUrl}
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                <button
                  type="button"
                  className="rounded-lg bg-mist px-3 py-1.5"
                  onClick={() => setEditForm(formFromTag(tag))}
                >
                  Editar
                </button>
                <button
                  type="button"
                  className="rounded-lg bg-mist px-3 py-1.5"
                  onClick={() => setSelectedCode(tag.code)}
                >
                  Ver QR
                </button>
                <button
                  type="button"
                  className="rounded-lg bg-mist px-3 py-1.5"
                  onClick={() => copyUrl(tag.code)}
                >
                  Copiar URL
                </button>
                <button
                  type="button"
                  disabled={pending}
                  className="rounded-lg bg-mist px-3 py-1.5 disabled:opacity-50"
                  onClick={() => submit({ ...formFromTag(tag), active: !tag.active }, "update")}
                >
                  {tag.active ? "Desactivar" : "Activar"}
                </button>
              </div>
              {editForm?.code === tag.code && (
                <div className="mt-4 space-y-3 border-t border-ink/10 pt-4">
                  <TagFields form={editForm} isEditing onChange={setEditForm} />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => submit(editForm, "update")}
                      className="rounded-xl bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      Guardar cambios
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditForm(null)}
                      className="rounded-xl border border-ink/15 px-4 py-2 text-sm font-semibold"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
