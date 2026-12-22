-- Drizzle şemasında ifade edilmeyen bütünlük kuralları.
ALTER TABLE users ADD CONSTRAINT users_avatar_fk FOREIGN KEY (avatar_file_id) REFERENCES files(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE files ADD CONSTRAINT files_event_fk FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE games ADD CONSTRAINT games_final_version_fk FOREIGN KEY (final_version_id) REFERENCES game_versions(id) ON DELETE SET NULL;
--> statement-breakpoint
-- Arşiv kilidi: uygulama hatası olsa bile arşivlenmiş etkinliğin görünen kayıtları değişmez.
CREATE FUNCTION guard_archived() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.event_id ELSE NEW.event_id END;
BEGIN
  IF EXISTS (SELECT 1 FROM events WHERE id = target AND status = 'archived') THEN
    RAISE EXCEPTION 'event_archived' USING ERRCODE = 'P0001';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
--> statement-breakpoint
DO $$ DECLARE tbl text; BEGIN
  FOREACH tbl IN ARRAY ARRAY['event_themes','faqs','sponsors','awards','results','teams','trainings','criteria','games','votes','budget_entries','earnings'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION guard_archived()', tbl || '_archive_guard', tbl);
  END LOOP;
END $$;
--> statement-breakpoint
CREATE FUNCTION guard_archived_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'archived' AND (TG_OP = 'DELETE' OR NEW.status = 'archived') THEN
    RAISE EXCEPTION 'event_archived' USING ERRCODE = 'P0001';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
--> statement-breakpoint
CREATE TRIGGER events_archive_guard BEFORE UPDATE OR DELETE ON events FOR EACH ROW EXECUTE FUNCTION guard_archived_event();
