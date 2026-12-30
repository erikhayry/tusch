Feature: Editing a panel's text in the right panel

  @REQ-019
  Scenario Outline: Captions can be added, changed and removed
    Given I made a comic from the article "https://example.com/article"
    When I open panel 2 and <action>
    Then panel 2 has the captions it had, <change>, also after a reload

    Examples:
      | action                                    | change                                                                    |
      | add the caption "A NEW CAPTION"           | with "A NEW CAPTION" added at the end, and the new caption field is empty |
      | change its first caption to "NEW CAPTION" | with the first one now "NEW CAPTION"                                      |
      | remove its first caption                  | without the first one                                                     |

  @REQ-020
  Scenario Outline: Dialogue lines can be changed and removed
    Given I made a comic from the article "https://example.com/article"
    When I open panel 2 and <action>
    Then panel 2 has the lines it had, <change>, also after a reload

    Examples:
      | action                                  | change                                |
      | change its first line to "NEW DIALOGUE" | with the first one now "NEW DIALOGUE" |
      | remove its first line                   | without the first one                 |

  @REQ-022
  Scenario: Changes persist locally across reloads
    Given I made a comic from the article "https://example.com/article"
    When I rename it to "Kept title" and add the caption "KEPT CAPTION" to panel 1
    And I reload the page
    Then the comic is titled "Kept title" and panel 1 shows "KEPT CAPTION", read from my browser's storage

  @REQ-225-1
  Scenario: Deleting a caption moves focus to the caption that took its place
    Given I made a comic from the article "https://example.com/article"
    When I delete caption 1 of panel 1
    Then focus is on the Delete button of caption 1

  @REQ-225-2
  Scenario: Deleting the last caption moves focus to the one before it, then to the heading
    Given I made a comic from the article "https://example.com/article"
    When I delete caption 2 of panel 1
    Then focus is on the Delete button of caption 1
    When I delete caption 1 of panel 1
    Then focus is on the Captions heading

  @REQ-225-3
  Scenario: Deleting a line of dialogue moves focus to the next line, and the only one to the heading
    Given I made a comic from the article "https://example.com/article"
    When I delete dialogue line 1 of panel 2
    Then focus is on the Delete button of dialogue line 1
    When I delete dialogue line 1 of panel 2
    Then focus is on the Dialogue heading

  @REQ-1078-1
  Scenario Outline: Captions and lines can change places
    Given I made a comic from the article "https://example.com/article"
    When I open panel 2 and move its first <text> down
    Then its first two <texts> have changed places, with focus on that <text>'s move button, also after a reload

    Examples:
      | text    | texts    |
      | caption | captions |
      | line    | lines    |

  @REQ-1078-2
  Scenario Outline: Leaving an edit keeps the words
    Given I made a comic from the article "https://example.com/article"
    When I start editing panel 1's first caption, type "DRAFT" and press <way out>
    Then the caption is as it was, and nothing is saved

    Examples:
      | way out  |
      | "Cancel" |
      | Escape   |

  @REQ-1078-3
  Scenario: A text can't be emptied by editing
    Given I made a comic from the article "https://example.com/article"
    When I empty panel 1's first caption and press "Save"
    Then I see "Write some text, or delete it instead." and the stored caption is as it was

  @REQ-423-2
  Scenario: A panel without captions or speech still leaves the room
    Given I made a comic from the article "https://example.com/article"
    And its first panel has no captions or speech
    When I add an image to that panel
    Then the image request still asks to keep the top-left quarter and the bottom band clear

  @REQ-495-1
  Scenario: A panel's setting shows its time of day and season as words
    Given I made a comic from the article "https://example.com/article"
    When I open its first panel
    Then its setting chips include "Morning" and "Spring", named "Time of day" and "Season"

  @REQ-495-2
  Scenario: A panel's setting shows its time of day and season in Swedish
    Given I made a comic from the article "https://example.com/article"
    And I chose Swedish
    When I open its first panel
    Then its setting chips include "Morgon" and "Vår", named "Tid på dygnet" and "Årstid"
