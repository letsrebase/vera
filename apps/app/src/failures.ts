import type { Failure } from "@vera/client";
import { words } from "@vera/ui";

/** Why something asked of the server was not done, and what to do. */
export const failures = words({
	it: {
		offline: "Il server non risponde. Controlla la connessione e riprova.",
		expired: "Non vale più. Ricomincia.",
		later: "Troppi tentativi. Riprova più tardi, o domani.",
		signed_out: "L'accesso di questo dispositivo è terminato. Accedi di nuovo.",
		unknown: "Non c'è più.",
		no_server: "Questa app non sa a quale server collegarsi. Scaricala dal tuo server, o chiedi a chi lo gestisce.",
		keychain: "Il portachiavi del sistema non risponde. Sbloccalo e riprova.",
		browser: "Il sistema non ha aperto il browser. Imposta un browser predefinito e riprova.",
		no_accounts: "Questo server non riesce a collegare account. Avvisa chi lo gestisce.",
		switched_off: "L'amministratore del server l'ha spento.",
		busy: "Hai già due collegamenti in corso. Chiudine uno, poi riprova.",
		not_an_address: "Non è un indirizzo mail. Controllalo e riprova.",
		mail_failed: "La mail non è partita. Controlla l’indirizzo e riprova.",
		wrong_numbers: "Numeri sbagliati. Guarda l’ultima mail.",
		numbers_over: "Questi numeri sono scaduti. Fattene mandare altri.",
		not_invited: "Per questo indirizzo non c'è un invito. Chiedi a chi usa Vera di invitarti.",
		other_address: "L'invito è per un altro indirizzo. Entra con l'indirizzo a cui è arrivato.",
		unverified: "Google non ha verificato questo indirizzo. Entra con i numeri per mail.",
		held: "Questo dispositivo non può ancora toccare i tuoi account collegati.",
		codes_wait:
			"Pochi giorni fa un codice ha tolto gli altri modi di entrare: per ora restano validi i codici che hai.",
		code_guard: "È stato usato un codice da pochi giorni: questo si fa da un dispositivo che c'era già.",
		failed: "Non è riuscito. Riprova; se succede ancora, avvisa chi gestisce il server.",
	},
	en: {
		offline: "The server does not answer. Check your connection and try again.",
		expired: "No longer valid. Start again.",
		later: "Too many tries. Try again later, or tomorrow.",
		signed_out: "This device is no longer signed in. Sign in again.",
		unknown: "It is not there any more.",
		no_server: "This app doesn’t know which server to use. Download it from your server, or ask whoever runs it.",
		keychain: "The system's keychain does not answer. Unlock it and try again.",
		browser: "The system did not open the browser. Set a default browser and try again.",
		no_accounts: "This server cannot connect accounts. Tell whoever runs it.",
		switched_off: "The server's administrator has switched it off.",
		busy: "You already have two connections in progress. Close one, then try again.",
		not_an_address: "That isn’t an email address. Check it and try again.",
		mail_failed: "The email wasn’t sent. Check the address and try again.",
		wrong_numbers: "Wrong numbers. Check the latest email.",
		numbers_over: "These numbers have expired. Have new ones sent.",
		not_invited: "There is no invitation for this address. Ask whoever uses Vera to invite you.",
		other_address: "The invitation is for another address. Sign in with the address it was sent to.",
		unverified: "Google hasn’t verified this address. Sign in with the numbers by email.",
		held: "This device has no access to your connected accounts yet.",
		codes_wait: "A code removed the other ways in a few days ago: for now the codes you have stay good.",
		code_guard: "A code was used a few days ago: this is done from a device that was there already.",
		failed: "It did not work. Try again; if it happens again, tell whoever runs the server.",
	},
});

const KNOWN: readonly string[] = Object.keys(failures.it);

/** What the core answered, as one of its reasons. */
export const failureOf = (error: unknown): Failure =>
	typeof error === "string" && KNOWN.includes(error) ? (error as Failure) : "failed";
