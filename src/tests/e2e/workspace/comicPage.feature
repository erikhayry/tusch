Feature: Comic details

  @REQ-103-1
  Scenario: The image format is a Comic details choice I can change at any time
    Given I made a comic from the article "https://example.com/article"
    When I open its Comic details
    Then it offers "Image format": "Portrait and landscape", "Portrait only" or "Landscape only"
    When I save "Landscape only" as its image format and reload the page
    Then its image format is "Landscape only"
    When I save "Portrait only" as its image format and reload the page
    Then its image format is "Portrait only"

  @REQ-027
  Scenario Outline: Comic details show the raw comic data
    When <making>
    And I open "View raw data" in its Comic details
    Then it shows the comic's id, title and story as JSON, <source>

    Examples:
      | making                                                                    | source         |
      | I make a comic from a story                                               | and no source  |
      | I make a comic from the article "https://example.com/article" and a story | and its source |

  @REQ-105-1
  Scenario: A comic keeps and shows the story it was made from
    When I make a comic from a story
    And I reload its workspace
    Then its Comic details show the story and no source link
    When I make a comic from the article "https://example.com/article" and a story
    Then its Comic details show the link and the story

  @REQ-297-1
  Scenario Outline: Comic details show the panel and character counts
    Given I made a comic with <panels> panels from the article "<article>"
    When I open its Comic details
    Then they say "<meta>"

    Examples:
      | panels | article                                              | meta                    |
      | 3      | https://example.com/article                          | 3 panels · 3 characters |
      | 1      | https://example.com/article/mock-error:one-character | 1 panel · 1 character   |
      | 1      | https://example.com/article/mock-error:no-characters | 1 panel                 |

  @REQ-372-4
  Scenario: Comic details show the instructions read-only
    When I make a comic with the instructions "Make it funny"
    Then its Comic details show "Instructions" "Make it funny" with a lock, not as a field I can edit
    And a comic made without instructions shows no "Instructions" there

  @REQ-498-1
  Scenario: A new comic starts with its style's look
    Given I made a comic with 1 panel in the "Noir" style from the article "https://example.com/article"
    When I open its Comic details
    Then they show "Noir" as the look of captions and of speech bubbles

  @REQ-498-4
  Scenario: The chosen look is kept after a reload
    Given I made a comic with 1 panel in the "Manga" style from the article "https://example.com/article"
    When I choose the "Noir" look for captions in Comic details and save it
    And I reload the page
    Then Comic details show "Noir" as the look of captions and "Manga" as the look of speech bubbles

  @REQ-540-6
  Scenario: A colour code that isn't a colour is refused
    Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
    When I give the captions my own colour "pink" in Comic details and save it
    Then I see "Enter a colour code like #FFB3C6." next to the caption colour
