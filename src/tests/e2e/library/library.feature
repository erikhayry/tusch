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
    And above the comics it offers "Full comic", which opens the composer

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
    And "Tusch" shows only once on the page, as the side panel's wordmark

  @REQ-533-1
  Scenario: Comics made from each other are stacked in my library
    Given I made a comic from the article "https://example.com/article"
    And I made a new episode from it
    When I open my library
    Then I see one stack labelled with the first comic's title and "2 episodes"
    And opening the stack lists both comics, the first one first
    And my library shows "Your comics" with 2 next to it

  @REQ-533-2
  Scenario: A comic made from an episode joins the same stack, whatever its story
    Given I made a comic from the article "https://example.com/article"
    And I made a new episode from it
    And from that episode I made another one, choosing "New story"
    When I open my library
    Then I see one stack labelled with the first comic's title and "3 episodes", listing them in the order they were made

  @REQ-533-3
  Scenario: A comic not made from another stays a single tile
    Given I made two comics from the article "https://example.com/article"
    When I open my library
    Then I see no stack, and both comics are single tiles

  @REQ-533-4
  Scenario: Deleting the first comic of a stack keeps the rest together
    Given I made a comic from the article "https://example.com/article"
    And I made two new episodes from it
    When I delete the first comic from my library
    Then the other two stay one stack, labelled with the second comic's title and "2 episodes"

  @REQ-533-5
  Scenario: A stack with one comic left becomes a single tile
    Given I made a comic from the article "https://example.com/article"
    And I made a new episode from it
    When I delete the first comic from my library
    Then I see no stack, and the new episode is an ordinary tile

  @REQ-902-3
  Scenario: Later covers in my library show their blurred copy until scrolled to
    Given I made five comics from the article "https://example.com/article"
    When I open my library on a 320 px wide screen
    Then the covers below the screen show blurred small copies
    When I scroll to the last comic
    Then its full cover replaces its blurred copy

  @REQ-1081-4
  Scenario: Deleting a series' first comic says which one takes its place
    Given I made a comic from the article "https://example.com/article"
    And I made a new episode from it
    When I choose "Delete" for the first comic in my library
    Then the dialog says that the second comic becomes the first episode of the series
