-- ============================================================
-- Pannello più veloce: permessi controllati una volta per richiesta.
--
-- 1. Le regole di accesso (RLS) del pannello chiamavano is_admin() /
--    is_owner() per ogni riga letta: su prodotti, varianti e immagini
--    (~14'600 prodotti) l'elenco prodotti impiegava ~0,8 s solo per
--    questo. Scritte come (select public.is_admin()) Postgres le calcola
--    una volta sola per richiesta. Stesse condizioni di prima: cambia
--    solo quante volte vengono valutate.
-- 2. is_admin() e is_owner() erano "parallel unsafe" (il valore
--    predefinito): con l'utente del pannello Postgres non poteva usare
--    piani paralleli e calcolava foto e varianti di tutti i prodotti
--    prima di prendere i 25 da mostrare. "parallel restricted": girano
--    solo nel processo principale, ma il resto della richiesta può
--    andare in parallelo.
-- In locale: prima pagina dell'elenco da ~830 a ~20 ms, ricerca da
-- ~780 a ~20 ms, conteggi delle schede da ~100 a ~2 ms.
-- Le regole su storage.objects (immagini) restano come sono.
-- Annullamento: supabase/annulla/20261211110000_permessi_veloci.sql
-- ============================================================

alter function public.is_admin() parallel restricted;
alter function public.is_owner() parallel restricted;

alter policy "admin legge attività" on public.activity_log using ((select public.is_admin()));
alter policy "admin legge utenti" on public.admin_users using ((select public.is_admin()));
alter policy "titolare aggiorna utenti" on public.admin_users using ((select public.is_owner())) with check ((select public.is_owner()));
alter policy "titolare elimina utenti" on public.admin_users using (((select public.is_owner()) AND (user_id <> (select auth.uid()))));
alter policy "admin gestisce calendario" on public.calendar_events using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy "admin gestisce categorie" on public.categories using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy "admin aggiorna clienti" on public.clients using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy "admin crea clienti" on public.clients with check ((select public.is_admin()));
alter policy "admin legge clienti" on public.clients using ((select public.is_admin()));
alter policy "titolare elimina clienti" on public.clients using ((select public.is_owner()));
alter policy "admin legge testi compatibilità" on public.fitment_texts using ((select public.is_admin()));
alter policy "admin legge dati fatturazione" on public.invoice_settings using ((select public.is_admin()));
alter policy "titolare aggiorna dati fatturazione" on public.invoice_settings using ((select public.is_owner())) with check ((select public.is_owner()));
alter policy "admin gestisce fatture" on public.invoices using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy "admin corregge pagamenti" on public.payments using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy "admin legge pagamenti" on public.payments using ((select public.is_admin()));
alter policy "admin registra pagamenti" on public.payments with check ((select public.is_admin()));
alter policy "titolare elimina pagamenti" on public.payments using ((select public.is_owner()));
alter policy "admin elimina compatibilità" on public.product_fitments using ((select public.is_admin()));
alter policy "admin legge compatibilità" on public.product_fitments using ((select public.is_admin()));
alter policy "admin gestisce immagini" on public.product_images using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy "admin gestisce varianti" on public.product_variants using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy "admin gestisce prodotti" on public.products using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy "admin legge cronologia" on public.request_events using ((select public.is_admin()));
alter policy "admin registra apertura email" on public.request_events with check (((select public.is_admin()) AND (type = 'mailto_opened'::text) AND (actor_id = (select auth.uid()))));
alter policy "admin legge righe richiesta" on public.request_items using ((select public.is_admin()));
alter policy "admin legge note" on public.request_notes using ((select public.is_admin()));
alter policy "admin scrive note" on public.request_notes with check (((select public.is_admin()) AND (author_id = (select auth.uid()))));
alter policy "autore elimina la propria nota" on public.request_notes using (((select public.is_admin()) AND (author_id = (select auth.uid()))));
alter policy "admin aggiorna richieste" on public.requests using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy "admin legge richieste" on public.requests using ((select public.is_admin()));
alter policy "titolare elimina richieste" on public.requests using ((select public.is_owner()));
alter policy "admin aggiunge note ai resi" on public.return_events with check (((select public.is_admin()) AND (kind = 'nota'::text)));
alter policy "admin legge storico resi" on public.return_events using ((select public.is_admin()));
alter policy "admin aggiorna resi" on public.returns using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy "admin apre resi" on public.returns with check ((select public.is_admin()));
alter policy "admin legge resi" on public.returns using ((select public.is_admin()));
alter policy "titolare elimina resi" on public.returns using ((select public.is_owner()));
alter policy "admin legge impostazioni" on public.site_settings using ((select public.is_admin()));
alter policy "admin legge veicoli" on public.vehicles using ((select public.is_admin()));
