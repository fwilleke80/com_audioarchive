> **0.13.3:** Account vote state and browser-to-account migration are described in [User profiles](user-profile.md#ratings). The rating permission option remains unchanged.

# Ratings

Punga Audio Archive provides Like and Dislike ratings.

## Configuration

The dedicated **Ratings** component-options tab controls:

- Whether ratings are enabled
- Whether everyone, registered users, or nobody may vote

Archive and Clip Detail display can be enabled independently and overridden by Archive menu items.

## Storage and requests

Rating requests use Joomla session and CSRF protection. Guest voting does not require a Joomla account when it is permitted by configuration.

Ratings are separate from aggregate play and download counters. Successful Like and Dislike button actions dispatch `audio.like` and `audio.dislike` through `onPungaAnalyticsRecord`. See [analytics events](../developer/analytics-events.md#rating-clicks-0186) for setup and counting rules.

## Display and sorting

In component options > Ratings, disable **Show Dislike buttons** to show only Like buttons in archive tables, cards and clip details. Existing dislikes remain stored but are ignored by archive Rating sorting while Dislike buttons are hidden. This does not change voting permissions.

Archive Rating sorting uses **likes minus dislikes** when Dislike buttons are shown, and **likes only** when they are hidden. Descending order runs from positive scores through zero (including unrated clips) to increasingly negative scores. Equal scores use clip ID as a stable tie-breaker.
