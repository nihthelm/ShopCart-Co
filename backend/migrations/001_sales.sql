-- A copy of paid orders, kept for reporting. MongoDB stays the source of truth.
CREATE TABLE orders (
  id                text PRIMARY KEY,
  customer_key      text NOT NULL,            -- a hash, so no customer details are stored here
  payment_method    text NOT NULL,
  coupon_code       text,
  subtotal_cents    integer NOT NULL CHECK (subtotal_cents >= 0),
  discount_cents    integer NOT NULL CHECK (discount_cents >= 0),
  tax_cents         integer NOT NULL CHECK (tax_cents >= 0),
  shipping_cents    integer NOT NULL CHECK (shipping_cents >= 0),
  total_cents       integer NOT NULL CHECK (total_cents >= 0),
  paid_at           timestamptz NOT NULL,
  refunded_at       timestamptz,
  source_updated_at timestamptz NOT NULL
);

CREATE TABLE order_items (
  order_id    text NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  line        smallint NOT NULL,
  product_id  text NOT NULL,
  name        text NOT NULL,
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  qty         integer NOT NULL CHECK (qty > 0),
  PRIMARY KEY (order_id, line)
);

-- Every report leaves refunded orders out
CREATE INDEX orders_paid_at ON orders (paid_at) WHERE refunded_at IS NULL;
CREATE INDEX orders_customer ON orders (customer_key, paid_at) WHERE refunded_at IS NULL;
