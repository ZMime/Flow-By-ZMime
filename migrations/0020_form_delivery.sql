CREATE TABLE form_delivery (
 site TEXT NOT NULL, submission TEXT NOT NULL,
 channel TEXT NOT NULL CHECK(channel IN ('email','webhook')),
 destination TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
 due INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'pending',
 PRIMARY KEY(site,submission,channel),
 FOREIGN KEY(site,submission) REFERENCES form_submissions(site,id) ON DELETE CASCADE
);
CREATE INDEX form_delivery_due ON form_delivery(state,due);
