# Looking after personal data: a short guide

For the owner and everyone who uses the admin. It says what to do when somebody asks about their data, and when something goes wrong.

> Written by a software assistant, **not a lawyer**. It follows what we could find of Singapore's Personal Data Protection Act (PDPA); the sources are in `handover.md`, section 8. Have it checked before you rely on it.
> This file is public. Never write names, contact details or details of a real incident into it.

## 1. First: decide who is responsible (owner)

The PDPA asks every business to make at least one person responsible for personal data and to **publish a business contact** for them.

1. Decide who it is. It can be you.
2. In the admin, open **Settings**, type a business address into **Public email**, tick **Owner has verified this** and press **Save**. It appears at once on the Contact page and in the Privacy Policy.
3. Check that somebody reads that mailbox every few days.

Until this is done, the Privacy Policy points people to the contact form, and **Security overview** shows a yellow "Check".

## 2. What we hold

| What | Where to find it | How long it stays |
|---|---|---|
| Enquiries: name, e-mail, phone, message, time of consent, scrambled internet address | **Enquiries** | 2 years after the status was last updated, then deleted automatically |
| Anonymous statistics | **Customer analytics**, as totals | 25 months |
| Scrambled phone numbers on vouchers | Not shown anywhere | 12 months after the promotion ended; then a random label takes their place and the amounts stay |
| Staff accounts: name, e-mail, role | **Users** | Accounts are switched off, never deleted, because records refer to them |
| Staff sign-ins and what staff did | **Security overview**, **Audit log** | No automatic end yet (an open point in `handover.md`) |
| Receipts and invoices, which may contain names | **Receipts** | About 5 years (**Settings**); not deleted automatically yet |

"Scrambled" means a code worked out with a secret key. We can recognise the same number again, but not read it.

## 3. When someone asks about their data

Answer within 30 days. If you need longer, tell them within those 30 days when you will answer.

1. **Make sure it is really them.** Answer to the e-mail address that is already stored with the enquiry. Never send someone's data to a new address just because a message asks for it.
2. Open **Enquiries** and search for their name or e-mail address. Look in the mailbox too, if they wrote there.
3. Then, depending on what they ask:
   - **"What do you have about me?"** Open the enquiry and send them what it shows, and say that it was used to answer them.
   - **"That is wrong."** An enquiry cannot be edited. Ask them to send the right details again, then delete the old one.
   - **"Delete it", or "I no longer agree".** Tick the enquiry, press **Delete** and confirm. This cannot be undone. The audit log keeps only that an enquiry was deleted, when and by whom.
4. Tell them that it is done.

Good to know:

- If your Supabase plan makes backups, a deleted enquiry stays in them until they expire.
- Statistics have no name attached, so nobody can find one person's clicks. Visitors can switch the counting off themselves in the Privacy Policy, under "Your choices".
- If you cannot settle a complaint, the person can go to the Personal Data Protection Commission (PDPC). Answer politely, and keep a note of what you did.

## 4. If personal data may have leaked

For example: a phone or laptop that was signed in is lost, a password was shared or guessed, a file went to the wrong person, or **Security overview** shows a sign-in that nobody recognises.

1. **Stop it, in the first hour.** In **Users**, open the person and press **Sign out everywhere**, then **Create reset link**; or set the status to disabled. If a key of a service (Supabase, Vercel, Resend, Cloudflare, Anthropic) may be known to someone else, have it replaced at once.
2. **Write down what you know:** what happened, when you noticed, whose data, how many people. **Audit log** shows who opened or exported what. Do not delete anything.
3. **Decide how serious it is, quickly.** It must be reported if it is likely to cause people significant harm, or if 500 or more people are affected. If you are not sure, ask for advice the same day.
4. **Report it to the PDPC within 3 calendar days** of deciding that it must be reported ([pdpc.gov.sg](https://www.pdpc.gov.sg)). If people are likely to be harmed, tell them too: what happened, which data, what they can do, and how to reach you.
5. **Afterwards,** fix the cause, and note in `PROJECT_LOG.md` what was changed, without any personal details.

## 5. Every day

- One account per person. Never share a password.
- When somebody leaves, disable their account in **Users** the same day.
- Use an enquiry only to answer it. Do not copy it into chat groups or onto private phones.
- Delete exported files (Excel, CSV) from computers when you no longer need them.
- Tell new staff that sign-ins and changes are recorded. The sign-in page says so too.

## 6. Once a year

- Read the Privacy Policy next to the table above. Is everything still true?
- Look at **Security overview** and settle everything that is not green.
- Go through **Users**. Does everyone on the list still work here?
- Check that the data protection terms of each service are accepted: Vercel, Supabase, and Resend, Cloudflare and Anthropic if they are in use.

## 7. Plans that need new rules first

The website does none of these today. Each one changes what the law asks of you, so plan the privacy side before building it, and get legal advice for the ones in bold.

- **Newsletters, WhatsApp or SMS offers:** a separate yes, an unsubscribe route that works, and Do Not Call checks.
- **Online orders or payments:** cancellation and refund rules, and a payment service that handles the card details.
- **Customer accounts or a loyalty card:** agreement when signing up, and a way to close the account.
- **Reviews or photos sent in by visitors:** house rules, someone who checks them, and a way to have something removed.
- Advertising or tracking cookies: they need permission before they are set.

## For developers

When you change what is collected, stored or shared, change these together:

- `src/lib/retention.ts`: how long things are kept, and the daily clean-up (tested in `tests/integration/retention.test.ts`).
- `src/lib/browser-storage.ts`: what the visitor's browser remembers.
- `src/app/[lang]/privacy/page.tsx`: the text **and its date**. `tests/unit/privacy.test.ts` compares it with the code, and `tests/e2e/privacy.spec.ts` with a real browser.
- The table in section 2 above, `docs/DATABASE_SCHEMA.md` (Retention) and `handover.md`, section 8.

An enquiry stores when the person agreed (`consent_at`). Which wording they agreed to is the version of the Privacy Policy and of the form in Git on that day.
