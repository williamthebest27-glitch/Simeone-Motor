-- Annulla il collegamento fatture ↔ richieste (migrazione
-- 20261208150000_fatture_da_richieste.sql).
-- Le fatture e i clienti creati dalle richieste restano: si perde solo il
-- collegamento (invoices.request_id) e le voci «Bozza di fattura creata»
-- nella cronologia delle richieste.
--
-- Prima va rimesso il pannello com'era (RequestDetail.tsx e
-- InvoiceEditor.tsx senza «Crea fattura» e senza request_id), poi questo file.
--
-- Non è una migrazione (questa cartella non viene eseguita da Supabase).
-- Per usarlo online: copiarlo in supabase/migrations/<data>_annulla_fatture_da_richieste.sql
-- e pubblicarlo con "npx supabase db push --linked".
begin;

drop function if exists public.create_invoice_from_request(uuid);
drop trigger if exists invoices_request_event on public.invoices;
drop function if exists public.log_invoice_from_request();

delete from public.request_events where type = 'invoice_created';
alter table public.request_events drop constraint request_events_type_check;
alter table public.request_events add constraint request_events_type_check check (type in (
  'created', 'status_changed', 'note_added', 'note_deleted',
  'notification_sent', 'confirmation_sent', 'email_sent',
  'email_failed', 'mailto_opened'));

drop index if exists public.invoices_request_idx;
alter table public.invoices drop column if exists request_id;

commit;
