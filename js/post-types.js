"use strict";

// The one list of post types. The dashboard tabs and the New Post form both read it.
// To add a type: add it here, give it a colour in css/post-types.css,
// and allow it in the database (see the end of sql/03-post-types-and-dates.sql).
const POST_TYPES = [
    { value: "announcements", label: "Announcements" },
    { value: "assembly", label: "Assembly" },
    { value: "events", label: "Events" },
    { value: "deadlines", label: "Deadlines" }
];

function postTypeLabel(value) {
    const type = POST_TYPES.find((item) => item.value === value);
    return type ? type.label : "Notice";
}