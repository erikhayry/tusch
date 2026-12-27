Feature: Asking before a removal

  @REQ-914-1
  Scenario Outline: The removal confirmation is a small box
    Given I made a comic from the article "https://example.com/article"
    When I open <place> at 1280 px and <action>
    Then a dialog in the middle of the screen asks <question>, no wider than 384 px
    And its title is 16 px text
    And "Cancel" and <confirm> sit side by side at its bottom right
    And the dialog looks as its baseline screenshot

    Examples:
      | place          | action                               | question          | confirm        |
      | the comic page | press "Delete panel" for panel 1     | "Delete panel 1?" | "Delete panel" |
      | my library     | choose "Delete" from its tile's menu | the comic's title | "Delete comic" |

  @REQ-914-2
  Scenario: The removal confirmation fits a phone
    Given I made a comic from the article "https://example.com/article"
    When I open the comic page at 320 px and press "Delete panel" for panel 1
    Then the dialog keeps a margin on both sides, and "Cancel" and "Delete panel" are fully visible without scrolling sideways

  @REQ-1065-1
  Scenario Outline: The removal confirmation is as tall as its content in Safari
    Given I made a comic from the article "https://example.com/article"
    When I open my library in Safari at <width> by <height> px and choose "Delete" from its tile's menu
    Then the dialog is no taller than its title, its text and its buttons with their spacing
    And "Cancel" and "Delete comic" are as tall as a button elsewhere
    And the dialog is in the middle of the screen, across and down

    Examples:
      | width | height |
      | 480   | 1100   |
      | 320   | 568    |
      | 1280  | 800    |

  @REQ-1065-2
  Scenario: A confirmation with more text than fits scrolls inside in Safari
    Given I made a comic and gave it a title too long to fit on a phone's screen
    When I open my library in Safari at 320 by 568 px and choose "Delete" from its tile's menu
    Then the dialog keeps a margin above and below
    And I can scroll inside it from the start of the title to "Delete comic"

  @REQ-1065-3
  Scenario Outline: Other dialogs don't stretch their content in Safari
    Given I made a comic from the article "https://example.com/article"
    When I open the "<dialog>" dialog in Safari at 480 by 1100 px
    Then its buttons are as tall as a button elsewhere
    And the dialog is in the middle of the screen, across and down

    Examples:
      | dialog        |
      | Add character |
      | Edit look     |

  @REQ-1065-4
  Scenario Outline: Every other confirmation box is as tall as its content in Safari
    Given I made a comic from the article "https://example.com/article" that has <what I remove>
    When I ask to remove <what I remove> in Safari at 480 by 1100 px
    Then the dialog is no taller than its title, its text and its buttons with their spacing
    And "Cancel" and <confirm> are as tall as a button elsewhere
    And the dialog is in the middle of the screen, across and down

    Examples:
      | what I remove                      | confirm               |
      | a panel                            | "Delete panel"        |
      | an empty page                      | "Delete page"         |
      | a panel's image                    | "Remove image"        |
      | the cover's image                  | "Remove image"        |
      | one version of a panel's image     | "Remove this version" |
      | a character's crop that isn't them | "Not this character"  |
      | a saved style                      | "Delete style"        |
