export const expireSubmissions = `DELETE FROM form_submissions WHERE rowid IN (
 SELECT f.rowid FROM submission_policies p JOIN form_submissions f ON f.site=p.site
 WHERE p.days>0 AND f.submitted < ? - p.days*86400000
 ORDER BY f.submitted LIMIT 250
)`;
