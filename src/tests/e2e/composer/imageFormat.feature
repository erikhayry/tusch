Feature: Creating a comic

  @REQ-416-1
  Scenario: New comic asks for the format, Panels or Pages, preset to Panels
    When I open the "Create New Comic" page
    Then it shows a "Format" choice with "Panels" and "Pages"
    And "Panels" is chosen
    And "Panels" is described by "One portrait image per panel, read one after another. Best on phones."
    And "Pages" is described by "Panels on pages, read as pages on wide screens. Two images per panel: the landscape is drawn after you approve each portrait."

  @REQ-1075-1
  Scenario Outline: A new AI comic opens with no cover and draws none by itself
    When I make a comic <from>
    Then its comic page opens with its panels, shows no cover and offers "Draw"
    And no cover is being drawn

    Examples:
      | from                                           |
      | from the article "https://example.com/article" |
      | from a typed story                             |
      | as a new episode of a comic I made             |

  @REQ-006
  Scenario: A new comic is Panels and its cover is drawn as a portrait only
    When I make a comic from the article "https://example.com/article" without changing the format
    And I select its cover and press "Draw"
    Then its Cover and settings show "Panels" as its format
    And its cover has a portrait image and no landscape image

  @REQ-416-2
  Scenario: A Pages comic's cover is drawn as a portrait and a landscape
    When I make a comic from the article "https://example.com/article" in the format "Pages"
    And I select its cover and press "Draw"
    Then its Cover and settings show "Pages" as its format
    And its cover has a portrait and a landscape image

  @REQ-1083-1
  Scenario: A comic saved as landscape only opens as Pages
    Given my browser stores a comic saved as "Landscape only", with an image for panel 1
    When I open it
    Then its Cover and settings show "Pages" as its format
    And panel 1 shows its landscape image on its page

  @REQ-416-3
  Scenario: Comics saved before image formats open as Pages
    Given my browser stores a comic saved before comics had an image format
    When I open it
    Then its Cover and settings show "Pages" as its format
