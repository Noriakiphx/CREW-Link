# CREW LINK authentication mail — AWS SES

Status: **prepared, not connected**. No SES identity, DNS changes, or SMTP credentials have been created. Automatic approval review rejected resource creation for the assistant-selected domain; exact resource approval is required before retrying.

## Reviewable plan

- AWS region: Tokyo (`ap-northeast-1`).
- Proposed identity: `crewlink.wakimotocorp.com` — awaiting the user's selection of this exact address/domain.
- Proposed From: `CREW LINK <noreply@crewlink.wakimotocorp.com>`.
- The user requested a sender separate from Rental Assist. The earlier `auth.rentalassist.jp` proposal is withdrawn and must not be provisioned.
- Authoritative DNS for `wakimotocorp.com` is MuuMuu Domain (`dns01.muumuu-domain.com` / `dns02.muumuu-domain.com`), as checked against public DNS. The existing same-name Route 53 zone is not authoritative; writing records there will not verify this domain.
- Initial DNS change: **three SES-provided DKIM CNAME records only** beneath `_domainkey.crewlink.wakimotocorp.com`, at the authoritative DNS provider. Add after inspecting the returned record names for conflicts. Do not invent DKIM tokens.
- No changes to existing MX, SPF, parent-domain DMARC, or website records. The earlier custom MAIL FROM and DMARC enforcement proposal is not included in this plan.
- SES currently has sandbox restrictions in Tokyo. Production sending is not approved. Obtain approval before promising general signup delivery.
- Do not enable dedicated IPs, deliverability add-ons, or other optional paid features.

## Supabase configuration after domain verification

The browser is signed out of Supabase Dashboard. Sign in to the existing `crew-link` project before configuring the following:

| Field | Value |
| --- | --- |
| Site URL | `https://crew-link-noriaki.workspace-209066.chatgpt.site` |
| Allowed redirect URL | `https://crew-link-noriaki.workspace-209066.chatgpt.site/` |
| Confirm email | Enabled |
| SMTP host | `email-smtp.ap-northeast-1.amazonaws.com` |
| SMTP port | `587` (STARTTLS) |
| Sender name | `CREW LINK` |
| Sender email | `noreply@crewlink.wakimotocorp.com` — only after address/domain approval and identity verification |
| SMTP username/password | Dedicated SES credentials, not an AWS login password or ordinary AWS secret key |
| Confirmation subject/body | Checked-in `supabase/config.toml` and `supabase/templates/confirmation.html` |

SMTP credentials must be entered directly into Supabase's secure SMTP settings, not chat, repository files, screenshots, or logs. Creating or expanding an IAM identity should use a separate least-privilege review. Do not create credentials before there is a secure way to deliver them to the intended settings.

The configuration file is desired configuration only. It does not update hosted Auth settings until an authenticated management operation applies it. Supabase's default SMTP service cannot be used to test the new template for a newly created Free plan project; custom SMTP must be configured first.

## Delivery verification

After configuration, use a user-approved recipient to test signup delivery, Japanese rendering, confirmation link return, confirmation-code verification, resend cooldown, and expired-code rejection. Verify the received message headers for DKIM/SPF/DMARC and check SES delivery/bounce/complaint status. Until those checks pass, describe mail delivery as unverified.
