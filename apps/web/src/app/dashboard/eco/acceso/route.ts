import { NextResponse } from "next/server";

import { getAccessToken, getSessionUser } from "@/lib/api.server";
import { marcaDeCuenta } from "@/lib/marca-de-cuenta.server";

/**
 * El acceso vigente del chat de Eco, y de qué cuenta es.
 *
 * EL FALLO QUE ESTO IMPIDE. La pantalla de Eco recibe el token de acceso al
 * pintarse y lo usa directamente contra la API. Ese token dura quince minutos y
 * nada lo renovaba mientras la persona seguía en la pantalla: pasado ese rato,
 * el envío respondía 401 —también el de quien escribía pidiendo ayuda, que se
 * rechazaba antes de que la API pudiera analizarlo—.
 *
 * CÓMO, SIN UN SEGUNDO PROTOCOLO. Cuelga de `/dashboard` a propósito, igual que
 * `cuenta-vigente`: el middleware renueva aquí el par vencido antes de llegar a
 * este código, con el mismo refresco y las mismas cookies que una navegación, y
 * sin sesión redirige. Esto sólo lee lo que el middleware ya dejó. El token que
 * se devuelve es el mismo que la página entrega como prop al chat; no se crea
 * ninguno ni se amplía a quién llega.
 *
 * La marca viaja al lado para que la pantalla compruebe que la sesión sigue
 * siendo de su cuenta antes de usar el token (`lib/eco/acceso-del-chat.ts`). Si
 * otra pestaña entró con otra cuenta, el token que hay en la cookie es de ella.
 */
export const dynamic = "force-dynamic";

const CABECERAS = { "cache-control": "no-store, private", vary: "Cookie" };

export function GET() {
  const usuario = getSessionUser();
  const token = getAccessToken();
  if (!usuario || !token) {
    return NextResponse.json(
      { marca: null, token: null },
      { headers: CABECERAS },
    );
  }
  return NextResponse.json(
    { marca: marcaDeCuenta(usuario.userId), token },
    { headers: CABECERAS },
  );
}
