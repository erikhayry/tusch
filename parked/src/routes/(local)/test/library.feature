Feature: Comic library

  @REQ-002
  Scenario: Delete a comic I made
    Given I made a comic from the article "https://example.com/article"
    When I delete it from my library
    Then my library no longer shows it
    And it is no longer saved in this browser

  @REQ-454-1
  Scenario: Deleting asks first, and Cancel keeps the comic
    Given I made a comic from the article "https://example.com/article"
    When I press its Delete button in my library
    Then a dialog asks me to confirm, with "Cancel" and "Yes, remove"
    When I choose "Cancel"
    Then the dialog closes, focus is back on the Delete button and my library still shows it

  @REQ-001
  Scenario: My library lists every comic and leads to a new one
    Given I made a comic from the article "https://example.com/article"
    When I open my library
    Then it lists my comic
    And each comic's "Read" link opens that comic
    And it has a "Create New Comic" link

  @REQ-235-1
  Scenario: A card shows the comic's cover, title and actions
    Given I made a comic from the article "https://example.com/article"
    When I open my library
    Then its card shows its cover, its title and its style and panel count, none of them a link
    And a screen reader skips the cover
    And the card's "Read <title>" and "Edit <title>" links open the reader and the comic page
    And the card has an icon-only "Delete Comic <title>" button

  @REQ-235-2
  Scenario: A comic without a cover shows "No cover yet"
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I open my library
    Then its card shows "No cover yet" in a box the shape of a cover, with no picture

  @REQ-235-3
  Scenario: The library fits the screen and loads later covers lazily
    Given I made five comics from the article "https://example.com/article"
    When I open my library on a 320 px wide screen
    Then I see one card per row and no sideways scrolling
    When I open my library on a 1280 px wide screen
    Then I see several cards per row, none narrower than 220 px
    And only the first four covers load right away; the later ones load lazily

  @REQ-295-1
  Scenario: A card says the comic's style and number of panels
    Given I made a comic with 1 panel in the "Anime" style from the article "https://example.com/article"
    When I open my library
    Then its card reads "Anime · 1 panel"

  @REQ-295-2
  Scenario: The heading counts my comics
    Given I made a comic from the article "https://example.com/article"
    And my library shows "Your comics" with 1 next to it
    When I delete it from my library
    Then my library shows "Your comics" with 0 next to it

  @REQ-295-3
  Scenario: The last tile starts a new comic
    Given I made a comic from the article "https://example.com/article"
    When I open my library
    Then its last tile is "Create New Comic" and it opens the create page
    And the page body has no other "Create New Comic" link and no "Settings" link

  @REQ-003
  Scenario: An empty library says so and offers a new comic
    Given I made a comic from the article "https://example.com/article"
    When I delete it from my library
    Then my library is empty
    And my library is still empty after I reload it

  @REQ-326-1
  Scenario: A first visit starts with an empty library
    Given I have never used the app
    When I open my library
    Then my library is empty
    And no comics are saved in this browser

  @REQ-326-2
  Scenario: Unchanged example comics from an earlier visit are removed
    Given I made a comic from the article "https://example.com/article"
    And my browser also stores the three bundled example comics from an earlier visit
    When I open my library
    Then it lists my comic
    And only my comic is saved in this browser

  @REQ-326-3
  Scenario: An example comic I changed stays as an ordinary comic
    Given my browser stores the three bundled example comics from an earlier visit, one renamed "Moon landing"
    When I open my library
    Then it lists "Moon landing"
    And its card reads its style and panel count with no "Example" part
    And only "Moon landing" is saved in this browser

  @REQ-026
  Scenario: Corrupt stored comics are kept aside and I start over
    Given my browser holds corrupt comic data
    When I open my library
    Then my library is empty
    And a copy of the corrupt data is kept aside

  @REQ-532-1
  Scenario: "Your comics" is the library's main heading
    Given I made a comic from the article "https://example.com/article"
    When I open my library
    Then the page's only main heading is "Your comics"
    And "Tusch" shows only once on the page, as the header link

  @REQ-533-1
  Scenario: Comics made from each other are grouped in my library
    Given I made a comic from the article "https://example.com/article"
    And I made a new comic with its characters
    When I open my library
    Then I see a group headed with the first comic's title and "2 comics"
    And the group shows both comics' cards, the first one first
    And my library shows "Your comics" with 2 next to it

  @REQ-533-2
  Scenario: A comic made from a grouped comic joins the same group, whatever its story
    Given I made a comic from the article "https://example.com/article"
    And I made a new comic with its characters
    And from that new comic I made another one, choosing "New story"
    When I open my library
    Then I see one group headed with the first comic's title and "3 comics", in the order they were made

  @REQ-533-3
  Scenario: A comic not made from another stays a single card
    Given I made two comics from the article "https://example.com/article"
    When I open my library
    Then I see no group, and both comics are single cards beside the "Create New Comic" tile

  @REQ-533-4
  Scenario: Deleting the first comic of a group keeps the rest together
    Given I made a comic from the article "https://example.com/article"
    And I made two new comics with its characters
    When I delete the first comic from my library
    Then the other two stay one group, headed with the second comic's title and "2 comics"

  @REQ-533-5
  Scenario: A group with one comic left becomes a single card
    Given I made a comic from the article "https://example.com/article"
    And I made a new comic with its characters
    When I delete the first comic from my library
    Then I see no group, and the new comic is a single card
