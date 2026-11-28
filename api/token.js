
export default async function handler(req, res) {

    if (req.method !== "GET") {
        return res.status(405).json({
            error: "method_not_allowed"
        });
    }

    res.setHeader("Cache-Control", "no-store");

    const cookies = parseCookies(req);
    const refreshToken = cookies.refresh_token;

    // Geen refresh-token beschikbaar
    if (!refreshToken) {
        return res.status(401).json({
            error: "reauthorization_required"
        });
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
        console.error("Google OAuth-instellingen ontbreken.");

        return res.status(500).json({
            error: "oauth_configuration_missing"
        });
    }

    // Nieuw access-token ophalen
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
        console.error("Google tokenverbinding mislukt:", error);

        return res.status(502).json({
            error: "google_temporarily_unavailable"
        });
    }

    // Google geeft een fout terug
    if (!response.ok) {

        console.error(
            "Google refreshfout:",
            data.error || "onbekende fout"
        );

        // Refresh-token ingetrokken of ongeldig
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

        // Andere fouten: cookie behouden
        return res.status(502).json({
            error: "google_token_refresh_failed"
        });
    }

    // Controleren of Google een access-token teruggeeft
    if (!data.access_token) {
        return res.status(502).json({
            error: "access_token_missing"
        });
    }

    // Access-token terugsturen
    return res.status(200).json({
        access_token: data.access_token,
        expires_in: data.expires_in
    });
}


// Cookie-parser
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
