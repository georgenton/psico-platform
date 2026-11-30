"use client";

import { useEffect, useState } from "react";
import { ECO_PRIVACY_NOTE } from "@psico/types";

/**
 * Inline info button that opens a friendly modal explaining what "solo
 * tú puedes leerlo" actually means. Replaces the previous "cifrado E2E"
 * copy that most users don't understand.
 *
 * Use it next to any copy that mentions the privacy guarantee (register,
 * login, unlock gates, etc.). The button itself is unobtrusive; the modal
 * uses an analogy (a lockbox with a single key) plus three concrete
 * consequences the user can act on.
 *
 * THE LOCKBOX IS THE DIARY'S, AND ONLY THE DIARY'S. This modal used to end with
 * «Lo mismo aplica a tus conversaciones con Eco», which is false (ADR 0007
 * §C): what you write to Eco travels in clear so an AI service can answer, and
 * Eco's replies are stored unencrypted. Every variant now carries the Eco
 * section, because every place this button sits next to talks about both.
 *
 * Login and register no longer explain Eco in their own paragraph: since the
 * owner's aesthetic review of 2026-11-30 that explanation lives only here.
 * The same review dropped the crisis-message storage note
 * (`ECO_PRIVACY_CRISIS_NOTE`) from this modal. The constant stays in
 * `@psico/types` because the mobile `DiarySecurityInfo` still shows it.
 */
type Variant = "basic" | "diario" | "eco";

export function PrivacyInfoButton({
  label = "¿Cómo?",
  variant = "basic",
}: {
  label?: string;
  /**
   * "basic" — the short lockbox explanation (register / login).
   * "diario" — adds two extra sections used at the diary unlock gate and in
   * Ajustes → Seguridad: (a) the key is your account password, and (b) why
   * YOU decide between "recordar en este dispositivo" and "pedir cada vez".
   * "eco" — the Eco unlock gate. Same key, different promise: it opens with
   * what happens to an Eco message and only then explains the diary.
   */
  variant?: Variant;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={
          variant === "eco"
            ? "Cómo se guarda lo que hablas con Eco"
            : "Cómo protegemos tu diario y qué pasa con Eco"
        }
        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium transition-colors"
        // Texto de acento sobre un fondo de acento: usa el escalón de TEXTO de
        // la rampa. Con lavender-600 este botón medía 3.76:1 en Energía, cuyo
        // acento es un naranja claro. lavender-700 lo deja en 5.35:1 y sigue
        // siendo el acento de cada ambiente, incluido el claro de Noche.
        style={{
          color: "var(--color-lavender-700)",
          background: "var(--color-lavender-50)",
        }}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
          <circle
            cx="12"
            cy="12"
            r="9"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path
            d="M12 8h.01M11 12h1v5h1"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {label}
      </button>

      {open ? (
        <PrivacyModal variant={variant} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

function PrivacyModal({
  variant,
  onClose,
}: {
  variant: Variant;
  onClose: () => void;
}) {
  const esEco = variant === "eco";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-modal-title"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(30, 20, 50, 0.55)",
        zIndex: 100,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--bg-surface)",
          borderRadius: 24,
          maxWidth: 460,
          width: "100%",
          padding: "32px 28px",
          boxShadow: "0 24px 60px rgba(30, 20, 50, 0.28)",
          maxHeight: "90vh",
          overflowY: "auto",
        }}
      >
        <div
          style={{
            fontSize: 42,
            lineHeight: 1,
            marginBottom: 12,
            textAlign: "center",
          }}
        >
          {esEco ? "🌿" : "🔒"}
        </div>
        <h2
          id="privacy-modal-title"
          style={{
            fontSize: 22,
            fontWeight: 700,
            textAlign: "center",
            marginBottom: 12,
            color: "var(--color-warm-900)",
          }}
        >
          {esEco
            ? "Cómo se guarda lo que hablas con Eco"
            : "Solo tú puedes leer tu diario"}
        </h2>

        {esEco ? (
          <>
            <p style={leadStyle}>{ECO_PRIVACY_NOTE}</p>
            <h3 style={sectionTitleStyle}>🔒 Tu diario va aparte</h3>
          </>
        ) : null}

        <p style={{ ...leadStyle, marginBottom: 20 }}>
          Piensa en tu diario como una <b>caja fuerte con una llave única</b> —
          solo tú la tienes.
        </p>

        <ul
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 14,
            marginBottom: 24,
            paddingLeft: 0,
            listStyle: "none",
          }}
        >
          <li style={rowStyle}>
            <span style={dotStyle}>🔑</span>
            <span>
              Tu llave se crea con tu contraseña.{" "}
              <b>Nunca sale de tu dispositivo.</b>
            </span>
          </li>
          <li style={rowStyle}>
            <span style={dotStyle}>👀</span>
            <span>
              Ni nuestro equipo puede abrir tu diario. De lo que escribes vemos
              texto revuelto; la fecha y, si los pones, el ánimo y las etiquetas
              sí se ven.
            </span>
          </li>
          <li style={rowStyle}>
            <span style={dotStyle}>📝</span>
            <span>
              Si olvidas tu contraseña, recuperar la <b>cuenta</b> y recuperar
              el <b>diario</b> son dos cosas distintas. La cuenta vuelve con el
              correo de restablecimiento; el diario, no — su contenido está
              cifrado con una clave que nace de tu contraseña, y una contraseña
              nueva no la reconstruye. Para eso está la{" "}
              <b>frase de respaldo de 12 palabras</b> que te damos la primera
              vez que abres tu diario: guárdala en un lugar seguro, porque es lo
              que vuelve a abrirlo.
            </span>
          </li>
        </ul>

        {esEco ? null : (
          <div style={sectionStyle}>
            <h3 style={sectionTitleStyle}>🌿 Con Eco es distinto</h3>
            <p style={sectionBodyStyle}>{ECO_PRIVACY_NOTE}</p>
          </div>
        )}

        {variant !== "basic" ? (
          <>
            <div style={sectionStyle}>
              <h3 style={sectionTitleStyle}>🔑 Es tu misma contraseña</h3>
              <p style={sectionBodyStyle}>
                La llave de tu diario se crea con{" "}
                <b>la misma contraseña con la que inicias sesión</b>. No tienes
                que recordar una clave aparte. Si cambias tu contraseña desde
                Seguridad, tu diario se vuelve a proteger con la nueva —
                automáticamente.
              </p>
            </div>

            <div style={sectionStyle}>
              <h3 style={sectionTitleStyle}>🤝 Tú decides: recordar o pedir</h3>
              <p style={sectionBodyStyle}>
                Como <b>nadie más que tú</b> puede abrir tu diario (ni
                nosotros), también eres tú quien decide qué tan cómodo o qué tan
                estricto quieres que sea:
              </p>
              <ul
                style={{
                  margin: "10px 0 0",
                  paddingLeft: 0,
                  listStyle: "none",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <li style={rowStyle}>
                  <span style={dotStyle}>💾</span>
                  <span>
                    <b>Recordar en este dispositivo:</b> abres tu diario sin
                    escribir la contraseña cada vez. Cómodo para tu teléfono o
                    computadora personal.
                  </span>
                </li>
                <li style={rowStyle}>
                  <span style={dotStyle}>🔒</span>
                  <span>
                    <b>Pedir cada vez:</b> te pedimos la contraseña en cada
                    sesión. Ideal en equipos compartidos o prestados.
                  </span>
                </li>
              </ul>
              <p style={{ ...sectionBodyStyle, marginTop: 12 }}>
                Puedes cambiar esto cuando quieras en <b>Ajustes → Seguridad</b>
                , y bloquear tu diario al instante si prestas tu equipo.
                Recordarlo es tan seguro como tu propia sesión: si alguien más
                usa tu dispositivo desbloqueado, podría verlo — por eso la
                decisión es tuya.
              </p>
            </div>
          </>
        ) : null}

        <button
          type="button"
          onClick={onClose}
          style={{
            width: "100%",
            padding: "12px 16px",
            borderRadius: 14,
            fontSize: 14,
            fontWeight: 600,
            color: "white",
            background: "var(--color-lavender-600)",
            border: "none",
            cursor: "pointer",
          }}
        >
          Entendido
        </button>
      </div>
    </div>
  );
}

const leadStyle: React.CSSProperties = {
  fontSize: 15,
  lineHeight: 1.55,
  color: "var(--color-warm-700)",
  marginBottom: 20,
  textAlign: "center",
};

const rowStyle: React.CSSProperties = {
  display: "flex",
  gap: 12,
  alignItems: "flex-start",
  fontSize: 14,
  lineHeight: 1.5,
  color: "var(--color-warm-700)",
};

const dotStyle: React.CSSProperties = {
  fontSize: 20,
  lineHeight: 1,
  flexShrink: 0,
  width: 28,
  height: 28,
  borderRadius: 14,
  background: "var(--color-lavender-50)",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};

const sectionStyle: React.CSSProperties = {
  borderTop: "1px solid var(--color-warm-100)",
  paddingTop: 18,
  marginBottom: 18,
};

const sectionTitleStyle: React.CSSProperties = {
  fontSize: 15,
  fontWeight: 700,
  color: "var(--color-warm-900)",
  marginBottom: 8,
};

const sectionBodyStyle: React.CSSProperties = {
  fontSize: 13.5,
  lineHeight: 1.55,
  color: "var(--color-warm-700)",
  margin: 0,
};
