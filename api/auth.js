
import crypto from "crypto";

export default async function handler(req, res) {

    if (req.method !== "GET") {
        return res.status(405).send("Method not allowed");
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
        return res.status(500).send(
            "Google OAuth instellingen ontbreken."
        );
    }

    const protocol = req.headers["x-forwarded-proto"] || "https";
    const host = req.headers.host;
    const redirectUri = protocol + "://" + host + "/api/auth";

    const cookies = parseCookies(req);

    const secure = process.env.NODE_ENV === "production"
        ? "; Secure"
        : "";

    const clearStateCookie =
        "oauth_state=; HttpOnly; Max-Age=0; Path=/; SameSite=Lax" +
        secure;

    // ==========================================
    // GOOGLE GEEFT EEN FOUT TERUG
    // ==========================================

    if (req.query.error) {

        res.setHeader("Set-Cookie", clearStateCookie);

        return res.status(400).send(
            "Google-aanmelding niet voltooid. " +
            "Je kunt de website opnieuw openen om het nog eens te proberen."
        );
    }

    // ==========================================
    // GOOGLE CALLBACK
    // ==========================================

    if (req.query.code) {

        const code = req.query.code;
        const returnedState = req.query.state;
        const savedState = cookies.oauth_state;

        if (
            typeof code !== "string" ||
            !savedState ||
            savedState !== returnedState
        ) {
            res.setHeader("Set-Cookie", clearStateCookie);

            return res.status(400).send(
                "Ongeldige OAuth-aanvraag. Probeer opnieuw."
            );
        }

        let tokenResponse;
        let tokens;

        try {

            tokenResponse = await fetch(
                "https://oauth2.googleapis.com/token",
                {
                    method: "POST",
                    headers: {
                        "Content-Type":
                            "application/x-www-form-urlencoded"
                    },
                    body: new URLSearchParams({
                        code: code,
                        client_id: clientId,
                        client_secret: clientSecret,
                        redirect_uri: redirectUri,
                        grant_type: "authorization_code"
                    })
                }
            );

            tokens = await tokenResponse.json();

        } catch (error) {

            console.error("Google tokenverbinding mislukt.");

            return res.status(502).send(
                "Google is tijdelijk niet bereikbaar. Probeer opnieuw."
            );
        }

        if (!tokenResponse.ok) {

            console.error(
                "Google tokenfout:",
                tokens.error || "onbekende fout"
            );

            res.setHeader("Set-Cookie", clearStateCookie);

            return res.status(502).send(
                "Google kon de aanmelding niet voltooien."
            );
        }

        // ==========================================
        // REFRESH TOKEN BEWAREN
        // ==========================================

        let refreshToken = tokens.refresh_token;

        // Google geeft niet bij iedere aanmelding
        // opnieuw een refresh-token terug.
        // Een bestaande geldige token behouden we.

        if (!refreshToken && cookies.refresh_token) {
            refreshToken = cookies.refresh_token;
        }

        if (!refreshToken) {

            res.setHeader("Set-Cookie", clearStateCookie);

            console.error("Google gaf geen refresh-token terug.");

            return res.status(500).send(
                "Google gaf geen refresh token terug. " +
                "De Google-toestemming moet opnieuw worden verleend."
            );
        }

        // ==========================================
        // BEVEILIGDE, BLIJVENDE COOKIE
        // ==========================================

        const refreshCookie =
            "refresh_token=" +
            encodeURIComponent(refreshToken) +
            "; HttpOnly; Max-Age=31536000; Path=/; SameSite=Lax" +
            secure;

        res.setHeader("Set-Cookie", [
            refreshCookie,
            clearStateCookie
        ]);

        res.setHeader("Cache-Control", "no-store");

        return res.redirect(302, "/");
    }

    // ==========================================
    // START GOOGLE LOGIN
    // ==========================================

    const state = crypto.randomUUID();

    const stateCookie =
        "oauth_state=" +
        state +
        "; HttpOnly; Max-Age=600; Path=/; SameSite=Lax" +
        secure;

    res.setHeader("Set-Cookie", stateCookie);

    const params = new URLSearchParams({

        client_id: clientId,

        redirect_uri: redirectUri,

        response_type: "code",

        scope:
            "https://www.googleapis.com/auth/calendar.readonly",

        access_type: "offline",

        state: state
    });

    // Alleen een toestel zonder refresh-token-cookie
    // krijgt opnieuw het expliciete toestemmingsscherm.

    if (!cookies.refresh_token) {

        params.set("prompt", "consent");

        console.log("Nieuw toestel: Google-toestemming aanvragen.");

    } else {

        console.log("Bekend toestel: bestaande refresh-token gebruiken.");

    }

    const googleUrl =
        "https://accounts.google.com/o/oauth2/v2/auth?" +
        params.toString();

    return res.redirect(302, googleUrl);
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
