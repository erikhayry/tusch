Feature: Comic library

  @REQ-002
  Scenario: Delete a comic I made
    Given I made a comic from the article "https://example.com/article"
    When I delete it from my library
    Then my library no longer shows it
    And it is no longer saved in this browser

  @REQ-001
  Scenario: My library lists every comic and leads to a new one
    Given I made a comic from the article "https://example.com/article"
    When I open my library
    Then it lists my comic and the three example comics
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
    And each example comic's card reads "Example", its style and its panel count, such as "Example · Anime · 3 panels"

  @REQ-295-2
  Scenario: The heading counts my comics
    Given I made a comic from the article "https://example.com/article"
    And my library shows "Your comics" with 4 next to it
    When I delete it from my library
    Then my library shows "Your comics" with 3 next to it

  @REQ-295-3
  Scenario: The last tile starts a new comic
    Given I made a comic from the article "https://example.com/article"
    When I open my library
    Then its last tile is "Create New Comic" and it opens the create page
    And the page body has no other "Create New Comic" link and no "Settings" link

  @REQ-003
  Scenario: An empty library leads to creating a comic
    Given I made a comic from the article "https://example.com/article"
    When I delete every comic from my library
    Then I am on the "Create New Comic" page
    And when I open my library again it shows the three example comics

  @REQ-004
  Scenario: A first visit gets the example comics
    Given I have never used the app
    When I open my library
    Then it shows exactly the three example comics
