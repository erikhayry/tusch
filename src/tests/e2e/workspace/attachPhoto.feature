Feature: Attach photos to a panel image

  @REQ-354-1
  Scenario: Attach several photos and remove one
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1
    And I attach 3 PNG photos
    Then I see a preview of each photo and a way to remove it
    When I choose "Remove photo 2"
    Then I see the previews of the other 2 photos

  @REQ-551-1
  Scenario: No more than 4 photos
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1
    And I choose 6 PNG photos at once
    Then 4 photos are attached
    And "Attach a photo" is no longer offered
    And I read "You can attach up to 4 photos."

  @REQ-354-2
  Scenario: Every photo is sent with the instructions
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1
    And I attach 3 PNG photos
    And I type the instructions "Use the house in the photos as the background"
    And I add the image
    Then each photo is sent ahead in a request of its own
    And the image request uses those 3 photos and the instructions, with no photo inside it
    And the panel has the new image

  @REQ-354-3
  Scenario: A removed photo is not sent
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1
    And I attach a PNG photo
    And I remove the photo
    And I add the image
    Then the request has no photo

  @REQ-354-5
  Scenario: Both formats get the photo
    Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
    And I switched off "Check after drawing" in Settings, opened over the comic
    When I open panel 1
    And I attach a PNG photo
    And I add the image
    Then the request has the photo once
    And the panel has a portrait and a landscape image

  # Decoding and scaling a 6000 by 4000 photo takes most of the default 10 s on a CI runner (#700).
  @REQ-354-6 @slow
  Scenario: Large photos are scaled down before they are sent
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1
    And I attach two 6000 by 4000 PNG photos
    And I add the image
    Then the panel has the new image
    And each photo is sent in a request under 4 MB, smaller than its file

  @REQ-354-7
  Scenario Outline: A file that is not a usable image is refused
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1
    And I attach <file> as my photo
    Then I am asked to choose a PNG, JPEG or WebP image
    And no photo preview is shown
    And no request is sent

    Examples:
      | file               |
      | a text file        |
      | a corrupt PNG file |

  @REQ-354-8
  Scenario: The photo is used once and not kept
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1
    And I attach a PNG photo
    And I add the image
    Then the panel has the new image
    And no photo is attached
    When I reload the page
    Then my browser storage holds no copy of the photo

  @REQ-354-9
  Scenario: The photos stay attached when generating fails
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1
    And I attach 2 PNG photos
    And I type the instructions "mock-error:upstream"
    And I add the image
    Then I see an error
    And both photos are still attached
