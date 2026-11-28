
export default async function handler(req, res) {

    if (req.method !== "GET") {
        return res.status(405).json({
            error: "method_not_allowed"
        });
    }

    res.setHeader("Cache-Control", "no-store");

    const cookies = parseCookies(req);
    const refreshToken = cookies.refresh_token;

    // ==========================================
    // GEEN REFRESH TOKEN BESCHIKBAAR
    // ==========================================

    if (!refreshToken) {

        return res.status(401).json({
            error: "reauthorization_required"
        });
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

    if (!clientId || !clientSecret) {

        return res.status(500).json({
            error: "oauth_configuration_missing"
        });
    }

    // ==========================================
    // NIEUW ACCESS TOKEN OPHALEN
    // ==========================================

    let response;
    let data;

    try {

        response = await fetch(
            "https://oauth2.googleapis.com/token",
            {
                method: "POST",

                headers: {
                    "Content-Type":
                        "application/x-www-form-urlencoded"
                },

                body: new URLSearchParams({

                    client_id: clientId,

                    client_secret: clientSecret,

                    refresh_token: refreshToken,

                    grant_type: "refresh_token"
                })
            }
        );

        data = await response.json();

    } catch (error) {

        console.error("Google tokenverbinding mislukt.");

        // Een netwerkfout betekent niet dat de
        // refresh-token ongeldig is.
        // Daarom verwijderen we de cookie NIET.

        return res.status(502).json({
            error: "google_temporarily_unavailable"
        });
    }

    // ==========================================
    // REFRESH TOKEN ONGELDIG OF INGETROKKEN
    // ==========================================

    if (!response.ok) {

        console.error(
            "Google refreshfout:",
            data.error || "onbekende fout"
        );

        if (data.error === "invalid_grant") {

            const secure =
                process.env.NODE_ENV === "production"
                    ? "; Secure"
                    : "";

            const clearCookie =
                "refresh_token=; HttpOnly; Max-Age=0; " +
                "Expires=Thu, 01 Jan 1970 00:00:00 GMT; " +
                "Path=/; SameSite=Lax" +
                secure;

            res.setHeader("Set-Cookie", clearCookie);

            return res.status(401).json({
                error: "reauthorization_required"
            });
        }

        // Andere fouten verwijderen de cookie niet.
        // Zo vermijden we dat een tijdelijke fout
        // een werkende aanmelding verloren doet gaan.

        return res.status(502).json({
            error: "google_token_refresh_failed"
        });
    }

    // ==========================================
    // ACCESS TOKEN TERUGSTUREN
    // ==========================================

    if (!data.access_token) {

        return res.status(502).json({
            error: "access_token_missing"
        });
    }

    return res.status(200).json({

        access_token: data.access_token,

        expires_in: data.expires_in
    });
}


// ==========================================
// COOKIE PARSER
// ==========================================

function parseCookies(req) {

    const header = req.headers.cookie || "";
    const cookies = {};

    header.split(";").forEach(function(cookie) {

        const index = cookie.indexOf("=");

        if (index === -1) {
            return;
        }

        const key = cookie.substring(0, index).trim();
        const value = cookie.substring(index + 1).trim();

        try {
            cookies[key] = decodeURIComponent(value);
        } catch {
            cookies[key] = value;
        }
    });

    return cookies;
}
export default async function handler(req, res) {

    const cookies = parseCookies(req);

    const refreshToken = cookies.refresh_token;

    if (!refreshToken) {

        return res.status(401).json({
            error: "not_logged_in"
        });
    }

    const clientId =
        process.env.GOOGLE_CLIENT_ID;

    const clientSecret =
        process.env.GOOGLE_CLIENT_SECRET;

    if (!clientId || !clientSecret) {

        return res.status(500).json({
            error: "Google OAuth instellingen ontbreken"
        });
    }

    // ==========================================
    // NIEUW ACCESS TOKEN OPHALEN
    // ==========================================

    const response = await fetch(
        "https://oauth2.googleapis.com/token",
        {
            method: "POST",

            headers: {
                "Content-Type":
                    "application/x-www-form-urlencoded"
            },

            body: new URLSearchParams({

                client_id: clientId,

                client_secret: clientSecret,

                refresh_token: refreshToken,

                grant_type: "refresh_token"
            })
        }
    );

    const data = await response.json();

    if (!response.ok) {

        console.error(
            "Google refresh fout:",
            data
        );

        return res.status(401).json({
            error: "refresh_failed"
        });
    }

    // ==========================================
    // ACCESS TOKEN TERUGSTUREN
    // ==========================================

    return res.status(200).json({

        access_token:
            data.access_token,

        expires_in:
            data.expires_in
    });
}


// ==========================================
// COOKIE PARSER
// ==========================================

function parseCookies(req) {

    const header =
        req.headers.cookie || "";

    const cookies = {};

    header.split(";").forEach(function(cookie) {

        const index =
            cookie.indexOf("=");

        if (index === -1) {
            return;
        }

        const key =
            cookie.substring(0, index).trim();

        const value =
            cookie.substring(index + 1).trim();

        cookies[key] =
            decodeURIComponent(value);
    });

    return cookies;
}
