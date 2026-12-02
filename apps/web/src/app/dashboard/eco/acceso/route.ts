import { NextResponse, type NextRequest } from "next/server";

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
 * SÓLO A QUIEN SABE DE QUIÉN ES. La pantalla manda la marca de su cuenta y el
 * token sólo viaja si la sesión es de esa misma cuenta. Si otra pestaña entró
 * con otra, se contesta con la marca y sin token: el de la otra cuenta no llega
 * a la memoria de esta pestaña. La marca no es un secreto ni autoriza nada.
 */
export const dynamic = "force-dynamic";

const CABECERAS = { "cache-control": "no-store, private", vary: "Cookie" };

export function GET(request: NextRequest) {
  const usuario = getSessionUser();
  const token = getAccessToken();
  if (!usuario || !token) {
    return NextResponse.json(
      { marca: null, token: null },
      { headers: CABECERAS },
    );
  }
  const marca = marcaDeCuenta(usuario.userId);
  const esperada = request.nextUrl.searchParams.get("marca");
  return NextResponse.json(
    { marca, token: esperada !== null && esperada === marca ? token : null },
    { headers: CABECERAS },
  );
}
