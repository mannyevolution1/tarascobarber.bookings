-- Keep the customer's choice separate from the actual tip recorded at payment.
-- Existing total_price remains the service subtotal including travel.
alter table public.bookings add column if not exists requested_tip numeric(10,2)
  not null default 0 check (requested_tip between 0 and 9999.99);
notify pgrst, 'reload schema';
