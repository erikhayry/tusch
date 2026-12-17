Feature: Panel images

  @REQ-015
  Scenario Outline: A panel image can be generated
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1 and <how>
    Then panel 1 shows its image, and its characters' crops are saved, also after a reload

    Examples:
      | how                                                   |
      | add its image                                         |
      | add its image with the instructions "A rainy night"   |
      | add its image, and the AI's first answer has no image |

  @REQ-016
  Scenario: A panel image can be replaced
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I replace the image of panel 1
    Then panel 1 shows a new image file in place of the old one

  @REQ-185-1
  Scenario Outline: An image request that gets no image is tried once more
    Given I made a comic from the article "https://example.com/article"
    When the AI answers my first request for <image> without an image
    Then the second try succeeds and I see the image, with no error
    But when both answers have no image, I see "The AI didn't return an image. Try again."

    Examples:
      | image         |
      | a panel image |

  @REQ-238-1
  Scenario: Each panel in the list is a card with its image or a placeholder, and its number and title
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open panel 1 and look at the panel list
    Then panel 1's card is one link, named "Panel 1" and its title, showing its image with an empty alt text
    And every other card is one link, named "Panel <number>" and its title, showing an empty 2:3 placeholder that screen readers skip, as big as that image

  @REQ-412-2
  Scenario: A look changed by an instruction is kept for later panels
    Given I made a comic from the article "https://example.com/article"
    When I make the first panel's image with the instruction "Give her red hair and a green coat"
    And I make the second panel's image
    Then the AI gets that character's description with red hair and a green coat

  @REQ-412-3
  Scenario: The changed look is kept after a reload
    Given I made a comic from the article "https://example.com/article"
    And I made the first panel's image with the instruction "Give her red hair and a green coat"
    When I reload the page and make the second panel's image
    Then the AI gets that character's description with red hair and a green coat

  @REQ-412-4
  Scenario: An image made without an instruction leaves the descriptions alone
    Given I made a comic from the article "https://example.com/article"
    When I make the first panel's image without an instruction
    Then every character's description is the same as before

  @REQ-412-5
  Scenario: A failed image leaves the descriptions alone
    Given I made a comic from the article "https://example.com/article"
    When making the first panel's image with the instruction "Give her red hair" fails
    Then every character's description is the same as before

  @REQ-423-1
  Scenario: A panel image leaves room for captions and speech
    Given I made a comic from the article "https://example.com/article"
    When I add an image to its first panel
    Then the image request asks to keep the top-left quarter and the bottom band free of faces, heads and key action, with only background there

  @REQ-323-6
  Scenario Outline: Controls in the workspace are at least 24 px tall
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open its first panel on a <width> px wide screen
    Then every visible button and link outside the site header is at least 24 px tall

    Examples:
      | width |
      | 1280  |
      | 320   |
