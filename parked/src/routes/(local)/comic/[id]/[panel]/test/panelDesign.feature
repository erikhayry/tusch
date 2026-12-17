Feature: The panel page's layout

  @REQ-323-2
  Scenario Outline: Add-panel buttons are "+" buttons in the panel list
    Given I made a comic from the article "https://example.com/article"
    When I open <view>
    Then <check>

    Examples:
      | view                                     | check                                                                                                                   |
      | its first panel on a 1280 px wide screen | the page's only add-panel buttons are plus icons in the panel list, one before panel 1 and one after each panel, each named by a tooltip |
      | the comic page                           | it has no "Add panel" button                                                                                            |

  @REQ-323-4
  Scenario Outline: Character references are toggle buttons
    Given I made a comic from the article "https://example.com/article"
    And its first and second panels have an image
    When I open panel 3
    Then <check>

    Examples:
      | check                                                                                                                       |
      | the character who speaks in panels 1, 2 and 3 has two 44 by 44 px reference toggles in a row that scrolls sideways          |
      | pressing one of that character's toggles releases the other, pressing it again releases it, and "1 selected" shows while one is pressed |
      | adding the image with one of that character's toggles pressed sends only that reference                                    |

  @REQ-323-5
  Scenario Outline: A panel can be deleted from its page
    Given I made <comic> from the article "https://example.com/article"
    And I generated an image for panel <number>
    When I delete panel <number> with the button below the cards on its page
    Then <opens> opens, and the comic no longer has that panel or its image files

    Examples:
      | comic             | number | opens               |
      | a comic           | 2      | panel 1             |
      | a comic           | 1      | the new first panel |
      | a one-panel comic | 1      | the comic page      |

  @REQ-323-6
  Scenario Outline: Controls on the panel page are at least 24 px tall
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open its first panel on a <width> px wide screen
    Then every visible button and link outside the site header is at least 24 px tall, and the dialogue avatars are <size> px

    Examples:
      | width | size |
      | 1280  | 28   |
      | 320   | 24   |

  @REQ-018
  Scenario Outline: Generated panel images produce character crops
    Given I made a comic from the article "https://example.com/article"
    And I set its image format to "<format>"
    When I open panel 1 and add its image
    Then every character who speaks in panel 1 has a head and a full-body crop from it, and each line shows its speaker's head, also after a reload

    Examples:
      | format                 |
      | Portrait and landscape |
      | Portrait only          |
      | Landscape only         |
