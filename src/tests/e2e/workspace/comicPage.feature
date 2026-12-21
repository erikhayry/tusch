Feature: Cover and settings

  @REQ-027
  Scenario Outline: Cover and settings show the raw comic data
    When <making>
    And I open "View raw data" in its Cover and settings
    Then it shows the comic's id, title and story as JSON, <source>

    Examples:
      | making                                                                    | source         |
      | I make a comic from a story                                               | and no source  |
      | I make a comic from the article "https://example.com/article" and a story | and its source |

  @REQ-105-1
  Scenario: A comic keeps and shows the story it was made from
    When I make a comic from a story
    And I reload its workspace
    Then its Cover and settings show the story and no source link
    When I make a comic from the article "https://example.com/article" and a story
    Then its Cover and settings show the link and the story

  @REQ-297-1
  Scenario Outline: Cover and settings show the panel and character counts
    Given I made a comic with <panels> panels from the article "<article>"
    When I open its Cover and settings
    Then they say "<meta>"

    Examples:
      | panels | article                                              | meta                    |
      | 3      | https://example.com/article                          | 3 panels · 3 characters |
      | 1      | https://example.com/article/mock-error:one-character | 1 panel · 1 character   |
      | 1      | https://example.com/article/mock-error:no-characters | 1 panel                 |

  @REQ-372-4
  Scenario: Cover and settings show the instructions read-only
    When I make a comic with the instructions "Make it funny"
    Then its Cover and settings show "Instructions" "Make it funny" with a lock, not as a field I can edit
    And a comic made without instructions shows no "Instructions" there

  @REQ-498-1
  Scenario: A new comic starts with its style's look
    Given I made a comic with 1 panel in the "Noir" style from the article "https://example.com/article"
    When I open its Cover and settings
    Then they show "Noir" as the look of captions and of speech bubbles

  @REQ-498-4
  Scenario: The chosen look is kept after a reload
    Given I made a comic with 1 panel in the "Manga" style from the article "https://example.com/article"
    When I choose the "Noir" look for captions in Cover and settings
    And I reload the page
    Then Cover and settings show "Noir" as the look of captions and "Manga" as the look of speech bubbles

  @REQ-540-6
  Scenario: A colour code that isn't a colour is refused
    Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
    When I give the captions my own colour "pink" in Cover and settings
    Then I see "Enter a colour code like #FFB3C6." next to the caption colour
