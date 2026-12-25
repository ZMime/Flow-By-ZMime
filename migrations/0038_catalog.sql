-- Site-scoped relational indexes. The editable documents remain authoritative.
-- Triggers cover older writers, imports, MCP edits and administrator writes equally.
CREATE TABLE seo_metadata (
 site TEXT NOT NULL, page TEXT NOT NULL,
 title TEXT NOT NULL, description TEXT NOT NULL, canonical TEXT, noindex INTEGER NOT NULL, schema_type TEXT,
 PRIMARY KEY(site,page),
 FOREIGN KEY(site,page) REFERENCES pages(site,id) ON DELETE CASCADE
);
CREATE TABLE redirects (
 site TEXT NOT NULL, page TEXT NOT NULL,
 position INTEGER NOT NULL, source TEXT NOT NULL, status INTEGER NOT NULL,
 PRIMARY KEY(site,page,position),
 FOREIGN KEY(site,page) REFERENCES pages(site,id) ON DELETE CASCADE
);
CREATE TABLE translations (
 site TEXT NOT NULL, page TEXT NOT NULL,
 language TEXT, group_key TEXT,
 PRIMARY KEY(site,page),
 FOREIGN KEY(site,page) REFERENCES pages(site,id) ON DELETE CASCADE
);
CREATE TABLE component_instances (
 site TEXT NOT NULL, page TEXT NOT NULL,
 block TEXT NOT NULL, component TEXT NOT NULL, variant TEXT,
 PRIMARY KEY(site,page,block),
 FOREIGN KEY(site,page) REFERENCES pages(site,id) ON DELETE CASCADE
);
CREATE TABLE navigation_menus (
 site TEXT NOT NULL, page TEXT NOT NULL,
 block TEXT NOT NULL, label TEXT,
 PRIMARY KEY(site,page,block),
 FOREIGN KEY(site,page) REFERENCES pages(site,id) ON DELETE CASCADE
);
CREATE TABLE forms (
 site TEXT NOT NULL, page TEXT NOT NULL,
 block TEXT NOT NULL, consent TEXT, success TEXT,
 PRIMARY KEY(site,page,block),
 FOREIGN KEY(site,page) REFERENCES pages(site,id) ON DELETE CASCADE
);
CREATE TABLE form_fields (
 site TEXT NOT NULL, page TEXT NOT NULL,
 block TEXT NOT NULL, position INTEGER NOT NULL, label TEXT NOT NULL, kind TEXT NOT NULL, required INTEGER NOT NULL,
 PRIMARY KEY(site,page,block,position),
 FOREIGN KEY(site,page) REFERENCES pages(site,id) ON DELETE CASCADE,
 FOREIGN KEY(site,page,block) REFERENCES forms(site,page,block) ON DELETE CASCADE
);
INSERT INTO seo_metadata
 SELECT p.site,p.id,coalesce(json_extract(p.document,'$.search.title'),p.title),coalesce(json_extract(p.document,'$.description'),''),json_extract(p.document,'$.search.canonical'),coalesce(json_extract(p.document,'$.noindex'),0),json_extract(p.document,'$.search.schema')
 FROM pages AS p;
INSERT INTO redirects
 SELECT p.site,p.id,b.key,json_extract(b.value,'$.from'),json_extract(b.value,'$.status')
 FROM pages AS p JOIN json_each(p.document,'$.redirects') b;
INSERT INTO translations
 SELECT p.site,p.id,json_extract(p.document,'$.language'),json_extract(p.document,'$.translationKey')
 FROM pages AS p;
INSERT INTO component_instances
 SELECT p.site,p.id,json_extract(b.value,'$.id'),json_extract(b.value,'$.instance.component'),json_extract(b.value,'$.instance.variant')
 FROM pages AS p JOIN json_each(p.document,'$.blocks') b WHERE json_extract(b.value,'$.instance.component') IS NOT NULL;
INSERT INTO navigation_menus
 SELECT p.site,p.id,json_extract(b.value,'$.id'),json_extract(b.value,'$.label')
 FROM pages AS p JOIN json_each(p.document,'$.blocks') b WHERE json_extract(b.value,'$.tag')='nav';
INSERT INTO forms
 SELECT p.site,p.id,json_extract(b.value,'$.id'),json_extract(b.value,'$.form.consent'),json_extract(b.value,'$.form.success')
 FROM pages AS p JOIN json_each(p.document,'$.blocks') b WHERE json_type(b.value,'$.form')='object';
INSERT INTO form_fields
 SELECT p.site,p.id,json_extract(b.value,'$.id'),f.key,json_extract(f.value,'$.label'),json_extract(f.value,'$.type'),json_extract(f.value,'$.required')
 FROM pages AS p JOIN json_each(p.document,'$.blocks') b JOIN json_each(b.value,'$.form.fields') f;
CREATE TRIGGER catalog_pages_insert AFTER INSERT ON pages BEGIN
 INSERT INTO seo_metadata
   SELECT p.site,p.id,coalesce(json_extract(p.document,'$.search.title'),p.title),coalesce(json_extract(p.document,'$.description'),''),json_extract(p.document,'$.search.canonical'),coalesce(json_extract(p.document,'$.noindex'),0),json_extract(p.document,'$.search.schema')
   FROM pages AS p WHERE p.rowid=NEW.rowid;
 INSERT INTO redirects
   SELECT p.site,p.id,b.key,json_extract(b.value,'$.from'),json_extract(b.value,'$.status')
   FROM pages AS p JOIN json_each(p.document,'$.redirects') b WHERE p.rowid=NEW.rowid;
 INSERT INTO translations
   SELECT p.site,p.id,json_extract(p.document,'$.language'),json_extract(p.document,'$.translationKey')
   FROM pages AS p WHERE p.rowid=NEW.rowid;
 INSERT INTO component_instances
   SELECT p.site,p.id,json_extract(b.value,'$.id'),json_extract(b.value,'$.instance.component'),json_extract(b.value,'$.instance.variant')
   FROM pages AS p JOIN json_each(p.document,'$.blocks') b WHERE p.rowid=NEW.rowid AND json_extract(b.value,'$.instance.component') IS NOT NULL;
 INSERT INTO navigation_menus
   SELECT p.site,p.id,json_extract(b.value,'$.id'),json_extract(b.value,'$.label')
   FROM pages AS p JOIN json_each(p.document,'$.blocks') b WHERE p.rowid=NEW.rowid AND json_extract(b.value,'$.tag')='nav';
 INSERT INTO forms
   SELECT p.site,p.id,json_extract(b.value,'$.id'),json_extract(b.value,'$.form.consent'),json_extract(b.value,'$.form.success')
   FROM pages AS p JOIN json_each(p.document,'$.blocks') b WHERE p.rowid=NEW.rowid AND json_type(b.value,'$.form')='object';
 INSERT INTO form_fields
   SELECT p.site,p.id,json_extract(b.value,'$.id'),f.key,json_extract(f.value,'$.label'),json_extract(f.value,'$.type'),json_extract(f.value,'$.required')
   FROM pages AS p JOIN json_each(p.document,'$.blocks') b JOIN json_each(b.value,'$.form.fields') f WHERE p.rowid=NEW.rowid;
END;
CREATE TRIGGER catalog_pages_update AFTER UPDATE ON pages BEGIN
 DELETE FROM form_fields WHERE site=OLD.site AND page=OLD.id;
 DELETE FROM forms WHERE site=OLD.site AND page=OLD.id;
 DELETE FROM navigation_menus WHERE site=OLD.site AND page=OLD.id;
 DELETE FROM component_instances WHERE site=OLD.site AND page=OLD.id;
 DELETE FROM translations WHERE site=OLD.site AND page=OLD.id;
 DELETE FROM redirects WHERE site=OLD.site AND page=OLD.id;
 DELETE FROM seo_metadata WHERE site=OLD.site AND page=OLD.id;
 INSERT INTO seo_metadata
   SELECT p.site,p.id,coalesce(json_extract(p.document,'$.search.title'),p.title),coalesce(json_extract(p.document,'$.description'),''),json_extract(p.document,'$.search.canonical'),coalesce(json_extract(p.document,'$.noindex'),0),json_extract(p.document,'$.search.schema')
   FROM pages AS p WHERE p.rowid=NEW.rowid;
 INSERT INTO redirects
   SELECT p.site,p.id,b.key,json_extract(b.value,'$.from'),json_extract(b.value,'$.status')
   FROM pages AS p JOIN json_each(p.document,'$.redirects') b WHERE p.rowid=NEW.rowid;
 INSERT INTO translations
   SELECT p.site,p.id,json_extract(p.document,'$.language'),json_extract(p.document,'$.translationKey')
   FROM pages AS p WHERE p.rowid=NEW.rowid;
 INSERT INTO component_instances
   SELECT p.site,p.id,json_extract(b.value,'$.id'),json_extract(b.value,'$.instance.component'),json_extract(b.value,'$.instance.variant')
   FROM pages AS p JOIN json_each(p.document,'$.blocks') b WHERE p.rowid=NEW.rowid AND json_extract(b.value,'$.instance.component') IS NOT NULL;
 INSERT INTO navigation_menus
   SELECT p.site,p.id,json_extract(b.value,'$.id'),json_extract(b.value,'$.label')
   FROM pages AS p JOIN json_each(p.document,'$.blocks') b WHERE p.rowid=NEW.rowid AND json_extract(b.value,'$.tag')='nav';
 INSERT INTO forms
   SELECT p.site,p.id,json_extract(b.value,'$.id'),json_extract(b.value,'$.form.consent'),json_extract(b.value,'$.form.success')
   FROM pages AS p JOIN json_each(p.document,'$.blocks') b WHERE p.rowid=NEW.rowid AND json_type(b.value,'$.form')='object';
 INSERT INTO form_fields
   SELECT p.site,p.id,json_extract(b.value,'$.id'),f.key,json_extract(f.value,'$.label'),json_extract(f.value,'$.type'),json_extract(f.value,'$.required')
   FROM pages AS p JOIN json_each(p.document,'$.blocks') b JOIN json_each(b.value,'$.form.fields') f WHERE p.rowid=NEW.rowid;
END;

CREATE INDEX component_pages ON component_instances(site,component);
CREATE INDEX language_groups ON translations(site,group_key,language);
CREATE INDEX redirect_sources ON redirects(site,source);
CREATE TABLE locales (
 site TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 language TEXT NOT NULL,
 PRIMARY KEY(site,language)
);
INSERT INTO locales SELECT id,locale FROM sites;
INSERT OR IGNORE INTO locales SELECT DISTINCT site,language FROM translations WHERE language IS NOT NULL;
CREATE TRIGGER locale_site AFTER INSERT ON sites BEGIN
 INSERT INTO locales VALUES(NEW.id,NEW.locale);
END;
CREATE TRIGGER locale_default AFTER UPDATE OF locale ON sites BEGIN
 INSERT INTO locales VALUES(NEW.id,NEW.locale) ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER locale_translation AFTER INSERT ON translations WHEN NEW.language IS NOT NULL BEGIN
 INSERT INTO locales VALUES(NEW.site,NEW.language) ON CONFLICT DO NOTHING;
END;

CREATE TABLE collection_fields (
 site TEXT NOT NULL, collection TEXT NOT NULL,
 position INTEGER NOT NULL, label TEXT NOT NULL, kind TEXT NOT NULL, required INTEGER NOT NULL, target TEXT,
 PRIMARY KEY(site,collection,position),
 FOREIGN KEY(site,collection) REFERENCES collections(site,id) ON DELETE CASCADE
);
INSERT INTO collection_fields
 SELECT p.site,p.id,b.key,coalesce(json_extract(b.value,'$.label'),json_extract(b.value,'$.key')),json_extract(b.value,'$.type'),coalesce(json_extract(b.value,'$.required'),0),json_extract(b.value,'$.target.collection')
 FROM collections AS p JOIN json_each(p.fields) b;
CREATE TRIGGER catalog_collections_insert AFTER INSERT ON collections BEGIN
 INSERT INTO collection_fields
   SELECT p.site,p.id,b.key,coalesce(json_extract(b.value,'$.label'),json_extract(b.value,'$.key')),json_extract(b.value,'$.type'),coalesce(json_extract(b.value,'$.required'),0),json_extract(b.value,'$.target.collection')
   FROM collections AS p JOIN json_each(p.fields) b WHERE p.rowid=NEW.rowid;
END;
CREATE TRIGGER catalog_collections_update AFTER UPDATE ON collections BEGIN
 DELETE FROM collection_fields WHERE site=OLD.site AND collection=OLD.id;
 INSERT INTO collection_fields
   SELECT p.site,p.id,b.key,coalesce(json_extract(b.value,'$.label'),json_extract(b.value,'$.key')),json_extract(b.value,'$.type'),coalesce(json_extract(b.value,'$.required'),0),json_extract(b.value,'$.target.collection')
   FROM collections AS p JOIN json_each(p.fields) b WHERE p.rowid=NEW.rowid;
END;

-- Existing records start with the last version available at upgrade time.
CREATE TABLE collection_item_versions (
 site TEXT NOT NULL, collection TEXT NOT NULL, item TEXT NOT NULL,
 version INTEGER NOT NULL, data TEXT NOT NULL, recorded INTEGER,
 PRIMARY KEY(site,collection,item,version),
 FOREIGN KEY(site,collection,item) REFERENCES collection_items(site,collection,id)
);
INSERT INTO collection_item_versions SELECT site,collection,id,version,data,NULL FROM collection_items;
CREATE TRIGGER item_created AFTER INSERT ON collection_items BEGIN
 INSERT INTO collection_item_versions VALUES(NEW.site,NEW.collection,NEW.id,NEW.version,NEW.data,unixepoch()*1000);
END;
CREATE TRIGGER item_updated AFTER UPDATE OF version ON collection_items WHEN NEW.version<>OLD.version BEGIN
 INSERT INTO collection_item_versions VALUES(NEW.site,NEW.collection,NEW.id,NEW.version,NEW.data,unixepoch()*1000);
END;

CREATE TABLE components (
 site TEXT NOT NULL,
 id TEXT NOT NULL, name TEXT NOT NULL, elements INTEGER NOT NULL,
 PRIMARY KEY(site,id),
 FOREIGN KEY(site) REFERENCES site_design(site) ON DELETE CASCADE
);
CREATE TABLE styles (
 site TEXT NOT NULL,
 id TEXT NOT NULL, name TEXT NOT NULL, retired INTEGER NOT NULL,
 PRIMARY KEY(site,id),
 FOREIGN KEY(site) REFERENCES site_design(site) ON DELETE CASCADE
);
CREATE TABLE design_tokens (
 site TEXT NOT NULL,
 id TEXT NOT NULL, name TEXT NOT NULL, color TEXT NOT NULL, dark_color TEXT,
 PRIMARY KEY(site,id),
 FOREIGN KEY(site) REFERENCES site_design(site) ON DELETE CASCADE
);
INSERT INTO components
 SELECT p.site,json_extract(b.value,'$.id'),json_extract(b.value,'$.name'),json_array_length(b.value,'$.blocks')
 FROM site_design AS p JOIN json_each(p.data,'$.components') b;
INSERT INTO styles
 SELECT p.site,json_extract(b.value,'$.id'),json_extract(b.value,'$.name'),coalesce(json_extract(b.value,'$.retired'),0)
 FROM site_design AS p JOIN json_each(p.data,'$.classes') b;
INSERT INTO design_tokens
 SELECT p.site,json_extract(b.value,'$.id'),json_extract(b.value,'$.name'),json_extract(b.value,'$.color'),json_extract(b.value,'$.darkColor')
 FROM site_design AS p JOIN json_each(p.data,'$.tokens') b;
CREATE TRIGGER catalog_site_design_insert AFTER INSERT ON site_design BEGIN
 INSERT INTO components
   SELECT p.site,json_extract(b.value,'$.id'),json_extract(b.value,'$.name'),json_array_length(b.value,'$.blocks')
   FROM site_design AS p JOIN json_each(p.data,'$.components') b WHERE p.rowid=NEW.rowid;
 INSERT INTO styles
   SELECT p.site,json_extract(b.value,'$.id'),json_extract(b.value,'$.name'),coalesce(json_extract(b.value,'$.retired'),0)
   FROM site_design AS p JOIN json_each(p.data,'$.classes') b WHERE p.rowid=NEW.rowid;
 INSERT INTO design_tokens
   SELECT p.site,json_extract(b.value,'$.id'),json_extract(b.value,'$.name'),json_extract(b.value,'$.color'),json_extract(b.value,'$.darkColor')
   FROM site_design AS p JOIN json_each(p.data,'$.tokens') b WHERE p.rowid=NEW.rowid;
END;
CREATE TRIGGER catalog_site_design_update AFTER UPDATE ON site_design BEGIN
 DELETE FROM design_tokens WHERE site=OLD.site;
 DELETE FROM styles WHERE site=OLD.site;
 DELETE FROM components WHERE site=OLD.site;
 INSERT INTO components
   SELECT p.site,json_extract(b.value,'$.id'),json_extract(b.value,'$.name'),json_array_length(b.value,'$.blocks')
   FROM site_design AS p JOIN json_each(p.data,'$.components') b WHERE p.rowid=NEW.rowid;
 INSERT INTO styles
   SELECT p.site,json_extract(b.value,'$.id'),json_extract(b.value,'$.name'),coalesce(json_extract(b.value,'$.retired'),0)
   FROM site_design AS p JOIN json_each(p.data,'$.classes') b WHERE p.rowid=NEW.rowid;
 INSERT INTO design_tokens
   SELECT p.site,json_extract(b.value,'$.id'),json_extract(b.value,'$.name'),json_extract(b.value,'$.color'),json_extract(b.value,'$.darkColor')
   FROM site_design AS p JOIN json_each(p.data,'$.tokens') b WHERE p.rowid=NEW.rowid;
END;

CREATE TABLE component_versions (
 site TEXT NOT NULL, version INTEGER NOT NULL,
 component TEXT NOT NULL, name TEXT NOT NULL, position INTEGER NOT NULL,
 PRIMARY KEY(site,version,component),
 FOREIGN KEY(site,version) REFERENCES design_history(site,version) ON DELETE CASCADE
);
INSERT INTO component_versions
 SELECT p.site,p.version,json_extract(b.value,'$.id'),json_extract(b.value,'$.name'),b.key
 FROM design_history AS p JOIN json_each(p.data,'$.components') b;
CREATE TRIGGER catalog_design_history_insert AFTER INSERT ON design_history BEGIN
 INSERT INTO component_versions
   SELECT p.site,p.version,json_extract(b.value,'$.id'),json_extract(b.value,'$.name'),b.key
   FROM design_history AS p JOIN json_each(p.data,'$.components') b WHERE p.rowid=NEW.rowid;
END;

CREATE INDEX component_history ON component_versions(site,component,version);
CREATE TABLE page_templates (
 workspace TEXT NOT NULL, id TEXT NOT NULL,
 title TEXT NOT NULL, revision INTEGER NOT NULL, elements INTEGER NOT NULL,
 PRIMARY KEY(workspace,id),
 FOREIGN KEY(workspace,id) REFERENCES workspace_layouts(workspace,id) ON DELETE CASCADE
);
INSERT INTO page_templates
 SELECT p.workspace,p.id,p.title,p.revision,coalesce(json_array_length(p.data,'$.blocks'),0)
 FROM workspace_layouts AS p;
CREATE TRIGGER catalog_workspace_layouts_insert AFTER INSERT ON workspace_layouts BEGIN
 INSERT INTO page_templates
   SELECT p.workspace,p.id,p.title,p.revision,coalesce(json_array_length(p.data,'$.blocks'),0)
   FROM workspace_layouts AS p WHERE p.rowid=NEW.rowid;
END;

CREATE TABLE release_files (
 site TEXT NOT NULL, release TEXT NOT NULL,
 path TEXT NOT NULL, digest TEXT NOT NULL,
 PRIMARY KEY(site,release,path),
 FOREIGN KEY(site,release) REFERENCES release_contents(site,release) ON DELETE CASCADE
);
INSERT INTO release_files
 SELECT p.site,p.release,json_extract(b.value,'$.key'),json_extract(b.value,'$.hash')
 FROM release_contents AS p JOIN json_each(p.manifest,'$.files') b;
CREATE TRIGGER catalog_release_contents_insert AFTER INSERT ON release_contents BEGIN
 INSERT INTO release_files
   SELECT p.site,p.release,json_extract(b.value,'$.key'),json_extract(b.value,'$.hash')
   FROM release_contents AS p JOIN json_each(p.manifest,'$.files') b WHERE p.rowid=NEW.rowid;
END;

CREATE TABLE fonts (
 site TEXT NOT NULL, id TEXT NOT NULL,
 name TEXT NOT NULL, bytes INTEGER NOT NULL,
 PRIMARY KEY(site,id),
 FOREIGN KEY(site,id) REFERENCES site_resources(site,id) ON DELETE CASCADE
);
INSERT INTO fonts
 SELECT p.site,p.id,p.name,length(p.data)
 FROM site_resources AS p WHERE p.id LIKE '%.woff2';
CREATE TRIGGER catalog_site_resources_insert AFTER INSERT ON site_resources BEGIN
 INSERT INTO fonts
   SELECT p.site,p.id,p.name,length(p.data)
   FROM site_resources AS p WHERE p.rowid=NEW.rowid AND p.id LIKE '%.woff2';
END;
CREATE TRIGGER catalog_site_resources_update AFTER UPDATE ON site_resources BEGIN
 DELETE FROM fonts WHERE site=OLD.site AND id=OLD.id;
 INSERT INTO fonts
   SELECT p.site,p.id,p.name,length(p.data)
   FROM site_resources AS p WHERE p.rowid=NEW.rowid AND p.id LIKE '%.woff2';
END;

CREATE TABLE plugins (
 site TEXT NOT NULL,
 id TEXT NOT NULL, name TEXT NOT NULL, version INTEGER NOT NULL,
 PRIMARY KEY(site,id),
 FOREIGN KEY(site) REFERENCES site_extensions(site) ON DELETE CASCADE
);
CREATE TABLE plugin_settings (
 site TEXT NOT NULL,
 plugin TEXT NOT NULL, enabled INTEGER NOT NULL,
 PRIMARY KEY(site,plugin),
 FOREIGN KEY(site) REFERENCES site_extensions(site) ON DELETE CASCADE,
 FOREIGN KEY(site,plugin) REFERENCES plugins(site,id) ON DELETE CASCADE
);
CREATE TABLE webhooks (
 site TEXT NOT NULL,
 plugin TEXT NOT NULL, event TEXT NOT NULL,
 PRIMARY KEY(site,plugin,event),
 FOREIGN KEY(site) REFERENCES site_extensions(site) ON DELETE CASCADE,
 FOREIGN KEY(site,plugin) REFERENCES plugins(site,id) ON DELETE CASCADE
);
INSERT INTO plugins
 SELECT p.site,json_extract(b.value,'$.manifest.id'),json_extract(b.value,'$.manifest.name'),json_extract(b.value,'$.manifest.version')
 FROM site_extensions AS p JOIN json_each(p.registry) b;
INSERT INTO plugin_settings
 SELECT p.site,json_extract(b.value,'$.manifest.id'),json_extract(b.value,'$.enabled')
 FROM site_extensions AS p JOIN json_each(p.registry) b;
INSERT INTO webhooks
 SELECT p.site,json_extract(b.value,'$.manifest.id'),json_extract(b.value,'$.manifest.webhook')
 FROM site_extensions AS p JOIN json_each(p.registry) b WHERE json_extract(b.value,'$.manifest.webhook') IS NOT NULL;
CREATE TRIGGER catalog_site_extensions_insert AFTER INSERT ON site_extensions BEGIN
 INSERT INTO plugins
   SELECT p.site,json_extract(b.value,'$.manifest.id'),json_extract(b.value,'$.manifest.name'),json_extract(b.value,'$.manifest.version')
   FROM site_extensions AS p JOIN json_each(p.registry) b WHERE p.rowid=NEW.rowid;
 INSERT INTO plugin_settings
   SELECT p.site,json_extract(b.value,'$.manifest.id'),json_extract(b.value,'$.enabled')
   FROM site_extensions AS p JOIN json_each(p.registry) b WHERE p.rowid=NEW.rowid;
 INSERT INTO webhooks
   SELECT p.site,json_extract(b.value,'$.manifest.id'),json_extract(b.value,'$.manifest.webhook')
   FROM site_extensions AS p JOIN json_each(p.registry) b WHERE p.rowid=NEW.rowid AND json_extract(b.value,'$.manifest.webhook') IS NOT NULL;
END;
CREATE TRIGGER catalog_site_extensions_update AFTER UPDATE ON site_extensions BEGIN
 DELETE FROM webhooks WHERE site=OLD.site;
 DELETE FROM plugin_settings WHERE site=OLD.site;
 DELETE FROM plugins WHERE site=OLD.site;
 INSERT INTO plugins
   SELECT p.site,json_extract(b.value,'$.manifest.id'),json_extract(b.value,'$.manifest.name'),json_extract(b.value,'$.manifest.version')
   FROM site_extensions AS p JOIN json_each(p.registry) b WHERE p.rowid=NEW.rowid;
 INSERT INTO plugin_settings
   SELECT p.site,json_extract(b.value,'$.manifest.id'),json_extract(b.value,'$.enabled')
   FROM site_extensions AS p JOIN json_each(p.registry) b WHERE p.rowid=NEW.rowid;
 INSERT INTO webhooks
   SELECT p.site,json_extract(b.value,'$.manifest.id'),json_extract(b.value,'$.manifest.webhook')
   FROM site_extensions AS p JOIN json_each(p.registry) b WHERE p.rowid=NEW.rowid AND json_extract(b.value,'$.manifest.webhook') IS NOT NULL;
END;

CREATE TABLE asset_folders (
 site TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 name TEXT NOT NULL,
 PRIMARY KEY(site,name)
);
INSERT INTO asset_folders SELECT DISTINCT site,folder FROM media_details WHERE folder<>'';
CREATE TRIGGER new_folder AFTER INSERT ON media_details WHEN NEW.folder<>'' BEGIN
 INSERT INTO asset_folders VALUES(NEW.site,NEW.folder) ON CONFLICT DO NOTHING;
END;
CREATE TRIGGER changed_folder AFTER UPDATE OF folder ON media_details WHEN NEW.folder<>'' BEGIN
 INSERT INTO asset_folders VALUES(NEW.site,NEW.folder) ON CONFLICT DO NOTHING;
END;
