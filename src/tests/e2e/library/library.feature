Feature: My library

  @REQ-326-1
  Scenario: A first visit starts with an empty library
    Given I have never used the app
    When I open my library
    Then my library is empty
    And no comics are saved in this browser

  @REQ-026
  Scenario: Corrupt stored comics are kept aside and I start over
    Given my browser holds corrupt comic data
    When I open my library
    Then my library is empty
    And a copy of the corrupt data is kept aside

  @REQ-001
  Scenario: My library lists every comic and leads to a new one
    Given I made a comic from the article "https://example.com/article"
    When I open my library
    Then it lists my comic
    And its tile's "Read" action opens the comic in the Reader, and its "Edit" action opens it in the workspace
    And it has a "New comic" button that opens the composer

  @REQ-235-1
  Scenario: A tile shows the comic's cover, title and actions
    Given I made a comic from the article "https://example.com/article"
    When I open my library
    Then its tile shows its cover, its title and its style and panel count, none of them a link
    And a screen reader skips the cover
    And the tile's "Read <title>" and "Edit <title>" actions open the Reader and the workspace
    And the tile has a menu button named for the comic, whose menu offers "Delete"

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

  @REQ-532-1
  Scenario: "Your comics" is the library's main heading
    Given I made a comic from the article "https://example.com/article"
    When I open my library
    Then the page's only main heading is "Your comics"
    And "Tusch" shows only once on the page, as the header link
