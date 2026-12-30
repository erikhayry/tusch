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

  @REQ-1079-3
  Scenario Outline: Cancel removes nothing
    Given I made a Pages comic from the article "https://example.com/article" that has <what I remove>
    When I ask to remove <what I remove> and press "Cancel"
    Then the dialog closes, focus is back on the button I pressed, and the comic is as it was

    Examples:
      | what I remove                  |
      | a panel                        |
      | an empty page                  |
      | a panel's image                |
      | one version of a panel's image |
      | the cover's image              |

  @REQ-1068-1
  Scenario: The cover's removal asks first on a phone
    Given I made a comic from the article "https://example.com/article"
    When I open Cover and settings at 480 by 1100 px, press "Redraw" and then "Remove image"
    Then a dialog asks "Delete the cover?" with "Cancel" and "Remove image", both fully visible and usable

  @REQ-1068-2
  Scenario: Confirming removes the cover's image on a phone
    Given I made a comic from the article "https://example.com/article"
    When I open Cover and settings at 480 by 1100 px, press "Redraw" and then "Remove image" and confirm
    Then the cover has no image
