-- Add full-text search vector for message search (FR-COMM-05)
ALTER TABLE "Message" ADD COLUMN "search_vector" tsvector;

CREATE INDEX "Message_search_vector_idx" ON "Message" USING GIN ("search_vector");

CREATE OR REPLACE FUNCTION messages_search_vector_update() RETURNS trigger AS $$
DECLARE
  sender_name text;
  channel_name text;
BEGIN
  IF NEW."deletedAt" IS NOT NULL THEN
    NEW."search_vector" := NULL;
    RETURN NEW;
  END IF;

  SELECT u.name INTO sender_name FROM "User" u WHERE u.id = NEW."senderId";
  SELECT c.name INTO channel_name FROM "Channel" c WHERE c.id = NEW."channelId";

  NEW."search_vector" := to_tsvector('english',
    coalesce(NEW.content, '') || ' ' ||
    coalesce(sender_name, '') || ' ' ||
    coalesce(channel_name, '')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER messages_search_vector_trigger
  BEFORE INSERT OR UPDATE OF content, "deletedAt", "senderId", "channelId"
  ON "Message"
  FOR EACH ROW EXECUTE FUNCTION messages_search_vector_update();

UPDATE "Message" m
SET "search_vector" = to_tsvector('english',
  coalesce(m.content, '') || ' ' ||
  coalesce(u.name, '') || ' ' ||
  coalesce(c.name, '')
)
FROM "User" u, "Channel" c
WHERE m."senderId" = u.id
  AND m."channelId" = c.id
  AND m."deletedAt" IS NULL;
